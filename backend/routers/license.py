"""Public license routes (device activation, status) and the credit-gated MP4/MOV export."""

import asyncio
import io
import logging
import shutil
import tempfile
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Optional

from PIL import Image, ImageOps
from pydantic import ValidationError
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pymongo import ReturnDocument

from lib.accounts import (DEVICE_COOKIE, account_status, device_session, ensure_account, has_unlimited, is_expired,
                          log_event, require_account)
from lib.db import db
from lib.security import hash_key, hash_token, new_device_token, normalize_key, now
from lib.popup_render import Settings, encode_mp4, load_pfp
from models.license import AccountStatus, ActivateRequest, ActivateResponse, ExportSettings

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_FAILED_ATTEMPTS = 10
ATTEMPT_WINDOW = timedelta(minutes=15)
MAX_PFP_BYTES = 8 * 1024 * 1024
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
                        samesite="none", path="/")


async def _new_session(user_id: str, license_id: str, request: Request, response: Response) -> str:
    token = new_device_token()
    await db.device_sessions.insert_one({
        "id": str(uuid.uuid4()), "token_hash": hash_token(token), "user_id": user_id, "license_id": license_id,
        "user_agent": request.headers.get("user-agent", "")[:300], "created_at": now(), "last_seen": now(),
    })
    _set_device_cookie(response, token)
    return token


async def _refresh_session_token(sess: dict, response: Response) -> str:
    token = new_device_token()
    updated = await db.device_sessions.update_one(
        {"id": sess["id"], "revoked": {"$ne": True}},
        {"$set": {"token_hash": hash_token(token), "last_seen": now()}},
    )
    if not updated.matched_count:
        raise HTTPException(status_code=401, detail="Device session is no longer active.")
    _set_device_cookie(response, token)
    return token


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
        device_token = (
            await _new_session(user_id, claimed["id"], request, response)
            if not sess else await _refresh_session_token(sess, response)
        )
        label = "Unlimited" if claimed["license_type"] == "unlimited" else f"{claimed['credits']} pop-up"
        await log_event("redeemed", user_id, claimed["id"], f"{label} license redeemed")
        account = await db.user_pop_up_credits.find_one({"user_id": user_id}, {"_id": 0})
        msg = ("Unlimited license activated." if claimed["license_type"] == "unlimited"
               else f"License activated. {claimed['credits']} pop-up credit{'s' if claimed['credits'] != 1 else ''} added.")
        return ActivateResponse(result="activated", message=msg, account=await account_status(account),
                                device_token=device_token)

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
            device_token = await _new_session(owner, lic["id"], request, response)
            await log_event("device_added", owner, lic["id"],
                            f"Device {bumped['activated_devices']}/{bumped['device_limit']} activated")
            account = await db.user_pop_up_credits.find_one({"user_id": owner}, {"_id": 0})
            return ActivateResponse(result="device_added", message="License activated on this device.",
                                    account=await account_status(account), device_token=device_token)
    await _record_failure(ip)
    raise _fail(409, "used")


def _clean_pfp(data: bytes) -> bytes:
    """Re-encode the upload as a <=512px PNG (rejects anything that is not a real image)."""
    with Image.open(io.BytesIO(data)) as im:
        im = ImageOps.exif_transpose(im).convert("RGBA")
        im.thumbnail((512, 512))
        buf = io.BytesIO()
        im.save(buf, "PNG")
        return buf.getvalue()


@router.post("/exports")
async def create_export(
    settings: str = Form(...),
    pfp: Optional[UploadFile] = File(None),
    account: dict = Depends(require_account),
):
    """Render the pop-up on the server and spend exactly one credit, only once the MP4 exists."""
    uid = account["user_id"]
    unlimited = await has_unlimited(account)
    if not unlimited and account.get("credits", 0) < 1:
        raise HTTPException(status_code=402, detail="No pop-up credits left. Activate another license key.")
    try:
        cfg = ExportSettings.model_validate_json(settings)
    except ValidationError:
        raise HTTPException(status_code=422, detail="Invalid pop-up settings.")
    if not cfg.username.strip().lstrip("@"):
        raise HTTPException(status_code=422, detail="Enter a username.")
    pfp_png = None
    if pfp is not None:
        data = await pfp.read(MAX_PFP_BYTES + 1)
        if len(data) > MAX_PFP_BYTES:
            raise HTTPException(status_code=413, detail="That picture is too large (max 8 MB).")
        if data:
            try:
                pfp_png = await asyncio.to_thread(_clean_pfp, data)
            except Exception:
                raise HTTPException(status_code=422, detail="That picture couldn't be read.")

    lock = _user_locks.setdefault(uid, asyncio.Lock())
    if lock.locked():
        raise HTTPException(status_code=429, detail="An export is already running for this license.")
    async with lock, _export_slots:
        workdir = Path(tempfile.mkdtemp(prefix="popup_"))
        try:
            out = workdir / "out.mp4"
            try:
                await asyncio.to_thread(encode_mp4, Settings(**cfg.model_dump()), load_pfp(pfp_png), out)
            except Exception:
                logger.exception("MP4 encoding failed for user %s", uid)
                out.unlink(missing_ok=True)
            if not out.exists() or out.stat().st_size == 0:
                await log_event("export_failed", uid, None, "Encoding failed (no credit used)")
                raise HTTPException(status_code=500, detail="Video encoding failed. No credit was used.")

            content = out.read_bytes()
            # The file exists: now spend exactly one credit, atomically and never below zero.
            # Re-read the account so a revocation / removed unlimited grant during the render is honoured.
            fresh = await db.user_pop_up_credits.find_one({"user_id": uid}, {"_id": 0})
            if not fresh or fresh.get("access_revoked"):
                raise HTTPException(status_code=403, detail="License access for this device has been revoked.")
            if await has_unlimited(fresh):
                await db.user_pop_up_credits.update_one({"user_id": uid, "access_revoked": {"$ne": True}},
                                                        {"$inc": {"exports_used": 1}})
                remaining = "unlimited"
            else:
                updated = await db.user_pop_up_credits.find_one_and_update(
                    {"user_id": uid, "credits": {"$gte": 1}, "access_revoked": {"$ne": True}},
                    {"$inc": {"credits": -1, "exports_used": 1}}, return_document=ReturnDocument.AFTER,
                )
                if not updated:
                    raise HTTPException(status_code=402, detail="No pop-up credits left. Activate another license key.")
                remaining = str(updated["credits"])
            try:
                await log_event("export", uid, None, "MP4 exported")
            except Exception:
                pass  # never withhold a paid video because of an audit-log write
        finally:
            shutil.rmtree(workdir, ignore_errors=True)

    return Response(content=content, media_type="video/mp4", headers={
        "Content-Disposition": 'attachment; filename="tiktok-follow-popup.mp4"',
        "X-Credits-Remaining": remaining,
        "Access-Control-Expose-Headers": "X-Credits-Remaining",
    })
