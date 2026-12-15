"""Public license routes (device activation, status) and the credit-gated MP4/MOV export."""

import asyncio
import os
import shutil
import tempfile
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Literal

import imageio_ffmpeg
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pymongo import ReturnDocument

from lib.accounts import (DEVICE_COOKIE, account_status, device_session, ensure_account, has_unlimited, is_expired,
                          log_event, require_account)
from lib.db import db
from lib.security import hash_key, hash_token, new_device_token, normalize_key, now
from models.license import AccountStatus, ActivateRequest, ActivateResponse

router = APIRouter()

MAX_FAILED_ATTEMPTS = 10
ATTEMPT_WINDOW = timedelta(minutes=15)
CANVAS_W, CANVAS_H = 1400, 1200
MAX_FRAMES = 200
MAX_FRAME_BYTES = 4 * 1024 * 1024
_export_slots = asyncio.Semaphore(2)
_user_locks: dict[str, asyncio.Lock] = {}

MSG = {
    "invalid": "This license key is invalid.",
    "used": "This license key has already been used.",
    "expired": "This license key has expired.",
    "revoked": "This license key has been revoked.",
    "own": "This license key is already active on this device.",
    "limit": "This license key has already been used.",
    "rate": "Too many failed attempts. Please wait 15 minutes and try again.",
}


def _ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")


def _fail(status: int, code: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": MSG[code]})


async def _record_failure(ip: str) -> None:
    await db.activation_attempts.insert_one({"ip": ip, "created_at": now()})


def _set_device_cookie(response: Response, token: str) -> None:
    response.set_cookie(DEVICE_COOKIE, token, max_age=400 * 24 * 3600, httponly=True, secure=True,
                        samesite="lax", path="/")


async def _new_session(user_id: str, license_id: str, request: Request, response: Response) -> None:
    token = new_device_token()
    await db.device_sessions.insert_one({
        "id": str(uuid.uuid4()), "token_hash": hash_token(token), "user_id": user_id, "license_id": license_id,
        "user_agent": request.headers.get("user-agent", "")[:300], "created_at": now(), "last_seen": now(),
    })
    _set_device_cookie(response, token)


@router.get("/license/me", response_model=AccountStatus)
async def license_me(request: Request):
    sess = await device_session(request)
    if not sess:
        return AccountStatus(active=False)
    account = await db.user_pop_up_credits.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    return await account_status(account)


@router.post("/license/activate", response_model=ActivateResponse)
async def activate(body: ActivateRequest, request: Request, response: Response):
    ip = _ip(request)
    recent = await db.activation_attempts.count_documents({"ip": ip, "created_at": {"$gt": now() - ATTEMPT_WINDOW}})
    if recent >= MAX_FAILED_ATTEMPTS:
        raise _fail(429, "rate")

    norm = normalize_key(body.key)
    lic = await db.licenses.find_one({"key_hash": hash_key(norm)}, {"_id": 0}) if norm else None
    if not lic:
        await _record_failure(ip)
        raise _fail(404, "invalid")
    if lic["status"] == "revoked":
        await _record_failure(ip)
        raise _fail(410, "revoked")

    sess = await device_session(request)
    if sess:
        acct = await db.user_pop_up_credits.find_one({"user_id": sess["user_id"]}, {"_id": 0})
        if acct and acct.get("access_revoked"):
            raise HTTPException(status_code=403, detail={"code": "access_revoked",
                                                         "message": "License access for this device has been revoked."})

    if lic["status"] == "unused":
        if is_expired(lic):
            await _record_failure(ip)
            raise _fail(410, "expired")
        user_id = sess["user_id"] if sess else str(uuid.uuid4())
        t = now()
        # Atomic one-time claim: only one request can flip unused -> redeemed.
        claimed = await db.licenses.find_one_and_update(
            {"id": lic["id"], "status": "unused", "$or": [{"expires_at": None}, {"expires_at": {"$gt": t}}]},
            {"$set": {"status": "redeemed", "redeemed_by": user_id, "redeemed_at": t}, "$inc": {"activated_devices": 1}},
            return_document=ReturnDocument.AFTER, projection={"_id": 0},
        )
        if not claimed:
            await _record_failure(ip)
            raise _fail(409, "used")
        await ensure_account(user_id)
        if claimed["license_type"] != "unlimited":
            await db.user_pop_up_credits.update_one({"user_id": user_id}, {"$inc": {"credits": claimed["credits"]}})
        await db.user_licenses.insert_one({
            "id": str(uuid.uuid4()), "user_id": user_id, "license_id": claimed["id"],
            "license_type": claimed["license_type"], "credits": claimed.get("credits"), "redeemed_at": t,
        })
        if not sess:
            await _new_session(user_id, claimed["id"], request, response)
        label = "Unlimited" if claimed["license_type"] == "unlimited" else f"{claimed['credits']} pop-up"
        await log_event("redeemed", user_id, claimed["id"], f"{label} license redeemed")
        account = await db.user_pop_up_credits.find_one({"user_id": user_id}, {"_id": 0})
        msg = ("Unlimited license activated." if claimed["license_type"] == "unlimited"
               else f"License activated. {claimed['credits']} pop-up credit{'s' if claimed['credits'] != 1 else ''} added.")
        return ActivateResponse(result="activated", message=msg, account=await account_status(account))

    # Already redeemed.
    owner = lic.get("redeemed_by")
    if sess and sess["user_id"] == owner:
        raise _fail(409, "own")
    if not sess and lic.get("device_limit", 1) > 1:
        # Extra device slot on the same account (never a second redemption: no credits are added).
        bumped = await db.licenses.find_one_and_update(
            {"id": lic["id"], "status": "redeemed", "activated_devices": {"$lt": lic.get("device_limit", 1)}},
            {"$inc": {"activated_devices": 1}}, return_document=ReturnDocument.AFTER, projection={"_id": 0},
        )
        if bumped:
            await _new_session(owner, lic["id"], request, response)
            await log_event("device_added", owner, lic["id"],
                            f"Device {bumped['activated_devices']}/{bumped['device_limit']} activated")
            account = await db.user_pop_up_credits.find_one({"user_id": owner}, {"_id": 0})
            return ActivateResponse(result="device_added", message="License activated on this device.",
                                    account=await account_status(account))
    await _record_failure(ip)
    raise _fail(409, "used")


async def _run_ffmpeg(args: list[str], timeout: int = 180) -> tuple[int, str]:
    proc = await asyncio.create_subprocess_exec(*args, stdout=asyncio.subprocess.DEVNULL,
                                                stderr=asyncio.subprocess.PIPE)
    try:
        _, err = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        proc.kill()
        return 1, "timeout"
    return proc.returncode, (err or b"").decode(errors="ignore")[-2000:]


@router.post("/exports")
async def create_export(
    frames: list[UploadFile] = File(...),
    fps: int = Form(30),
    offset_x: int = Form(0),
    offset_y: int = Form(0),
    background: Literal["green", "black", "transparent"] = Form("green"),
    account: dict = Depends(require_account),
):
    """Encode the uploaded animation frames and spend exactly one credit, only once the file exists."""
    uid = account["user_id"]
    unlimited = await has_unlimited(account)
    if not unlimited and account.get("credits", 0) < 1:
        raise HTTPException(status_code=402, detail="No pop-up credits left. Activate another license key.")
    if not (1 <= len(frames) <= MAX_FRAMES) or fps not in (24, 25, 30, 60):
        raise HTTPException(status_code=422, detail="Invalid frame data.")
    if not (-CANVAS_W <= offset_x <= CANVAS_W and -CANVAS_H <= offset_y <= CANVAS_H):
        raise HTTPException(status_code=422, detail="Invalid frame offset.")

    lock = _user_locks.setdefault(uid, asyncio.Lock())
    if lock.locked():
        raise HTTPException(status_code=429, detail="An export is already running for this license.")
    async with lock, _export_slots:
        workdir = Path(tempfile.mkdtemp(prefix="popup_"))
        try:
            for i, f in enumerate(frames):
                data = await f.read(MAX_FRAME_BYTES + 1)
                if len(data) > MAX_FRAME_BYTES or not data.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise HTTPException(status_code=422, detail="Frames must be PNG images.")
                (workdir / f"f{i:04d}.png").write_bytes(data)

            transparent = background == "transparent"
            ext = "mov" if transparent else "mp4"
            out = workdir / f"out.{ext}"
            ff = imageio_ffmpeg.get_ffmpeg_exe()
            bg = "black@0.0" if transparent else ("0x00FF00" if background == "green" else "0x000000")
            base = [ff, "-y", "-loglevel", "error",
                    "-f", "lavfi", "-i", f"color=c={bg}:s={CANVAS_W}x{CANVAS_H}:r={fps},format=rgba",
                    "-framerate", str(fps), "-i", str(workdir / "f%04d.png"),
                    "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
            overlay = f"[0:v][1:v]overlay={offset_x}:{offset_y}:shortest=1:format=auto"
            if transparent:
                args = base + ["-filter_complex", f"{overlay},format=yuva444p10le[v]", "-map", "[v]", "-map", "2:a",
                               "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le",
                               "-c:a", "aac", "-b:a", "128k", "-shortest", str(out)]
            else:
                args = base + ["-filter_complex",
                               f"{overlay},scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]",
                               "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-preset", "slow", "-crf", "12",
                               "-profile:v", "high", "-r", str(fps),
                               "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
                               "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", str(out)]
            code, err = await _run_ffmpeg(args)
            if code != 0 or not out.exists() or out.stat().st_size == 0:
                await log_event("export_failed", uid, None, "Encoding failed (no credit used)")
                raise HTTPException(status_code=500, detail="Video encoding failed. No credit was used.")

            # The file exists: now spend exactly one credit, atomically and never below zero.
            if unlimited and await has_unlimited(account):
                await db.user_pop_up_credits.update_one({"user_id": uid}, {"$inc": {"exports_used": 1}})
                remaining = "unlimited"
            else:
                updated = await db.user_pop_up_credits.find_one_and_update(
                    {"user_id": uid, "credits": {"$gte": 1}, "access_revoked": {"$ne": True}},
                    {"$inc": {"credits": -1, "exports_used": 1}}, return_document=ReturnDocument.AFTER,
                )
                if not updated:
                    raise HTTPException(status_code=402, detail="No pop-up credits left. Activate another license key.")
                remaining = str(updated["credits"])
            await log_event("export", uid, None, f"{ext.upper()} exported ({len(frames)} frames, {background})")
            content = out.read_bytes()
        finally:
            shutil.rmtree(workdir, ignore_errors=True)

    media = "video/quicktime" if ext == "mov" else "video/mp4"
    return Response(content=content, media_type=media, headers={
        "Content-Disposition": f'attachment; filename="tiktok-follow-popup.{ext}"',
        "X-Credits-Remaining": remaining,
        "Access-Control-Expose-Headers": "X-Credits-Remaining",
    })
