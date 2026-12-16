"""Account (device user) helpers shared by the public license routes and the admin routes."""

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException, Request

from lib.db import db
from lib.security import hash_token, now
from models.license import AccountStatus, AdminLicense, AdminUser, MyLicense

DEVICE_COOKIE = "tp_device"


def device_session_token(request: Request) -> Optional[str]:
    return request.headers.get("x-device-token") or request.cookies.get(DEVICE_COOKIE)


def aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def is_expired(lic: dict) -> bool:
    exp = aware(lic.get("expires_at"))
    return bool(exp and exp <= now())


def key_hint(lic: dict) -> str:
    return f"XXXX-XXXX-XXXX-{lic.get('key_last4', '????')}"


async def log_event(event: str, user_id: Optional[str] = None, license_id: Optional[str] = None,
                    detail: str = "") -> None:
    await db.license_redemption_history.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "license_id": license_id,
        "event": event, "detail": detail, "created_at": now(),
    })


async def has_unlimited(account: dict) -> bool:
    """Unlimited is derived, never stored: an admin grant or a live, redeemed unlimited key."""
    if account.get("admin_unlimited"):
        return True
    lic = await db.licenses.find_one({
        "redeemed_by": account["user_id"], "license_type": "unlimited", "status": "redeemed",
        "$or": [{"expires_at": None}, {"expires_at": {"$gt": now()}}],
    }, {"_id": 1})
    return lic is not None


async def ensure_account(user_id: str) -> dict:
    await db.user_pop_up_credits.update_one(
        {"user_id": user_id},
        {"$setOnInsert": {"user_id": user_id, "credits": 0, "exports_used": 0, "admin_unlimited": False,
                          "access_revoked": False, "created_at": now()}},
        upsert=True,
    )
    return await db.user_pop_up_credits.find_one({"user_id": user_id}, {"_id": 0})


async def device_session(request: Request) -> Optional[dict]:
    token = device_session_token(request)
    if not token:
        return None
    sess = await db.device_sessions.find_one({"token_hash": hash_token(token), "revoked": {"$ne": True}}, {"_id": 0})
    if sess:
        await db.device_sessions.update_one({"id": sess["id"]}, {"$set": {"last_seen": now()}})
    return sess


async def require_account(request: Request) -> dict:
    """Dependency: the activated device's account. 401 without a valid device, 403 when revoked."""
    sess = await device_session(request)
    if not sess:
        raise HTTPException(status_code=401, detail="Activate a license key first.")
    account = await db.user_pop_up_credits.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    if not account:
        raise HTTPException(status_code=401, detail="Activate a license key first.")
    if account.get("access_revoked"):
        raise HTTPException(status_code=403, detail="License access for this device has been revoked.")
    return account


async def account_status(account: Optional[dict]) -> AccountStatus:
    if not account:
        return AccountStatus(active=False)
    lics = await db.licenses.find({"redeemed_by": account["user_id"]}, {"_id": 0}).sort("redeemed_at", -1).to_list(500)
    unlimited = await has_unlimited(account)
    exhausted = not unlimited and account.get("credits", 0) < 1
    # A device whose credits are used up is locked out of the editor/preview until a new key is activated.
    return AccountStatus(
        active=not account.get("access_revoked", False) and not exhausted,
        exhausted=exhausted,
        user_id=account["user_id"],
        credits=account.get("credits", 0),
        unlimited=unlimited,
        access_revoked=account.get("access_revoked", False),
        exports_used=account.get("exports_used", 0),
        licenses=[MyLicense(license_id=l["id"], key_hint=key_hint(l), license_type=l["license_type"],
                            credits=l.get("credits"), status=l["status"], redeemed_at=l.get("redeemed_at"),
                            expires_at=l.get("expires_at")) for l in lics],
    )


def to_admin_license(lic: dict, account: Optional[dict] = None, unlimited: Optional[bool] = None) -> AdminLicense:
    return AdminLicense(
        id=lic["id"], key_hint=key_hint(lic), license_type=lic["license_type"], credits=lic.get("credits"),
        status=lic["status"], expired=is_expired(lic), created_at=lic["created_at"],
        expires_at=lic.get("expires_at"), redeemed_by=lic.get("redeemed_by"), redeemed_at=lic.get("redeemed_at"),
        revoked_at=lic.get("revoked_at"), device_limit=lic.get("device_limit", 1),
        activated_devices=lic.get("activated_devices", 0),
        user_credits=account.get("credits") if account else None, user_unlimited=unlimited,
    )


async def to_admin_user(account: dict) -> AdminUser:
    uid = account["user_id"]
    last = await db.device_sessions.find({"user_id": uid}).sort("last_seen", -1).limit(1).to_list(1)
    return AdminUser(
        user_id=uid, credits=account.get("credits", 0), unlimited=await has_unlimited(account),
        admin_unlimited=account.get("admin_unlimited", False), access_revoked=account.get("access_revoked", False),
        exports_used=account.get("exports_used", 0),
        license_count=await db.licenses.count_documents({"redeemed_by": uid}),
        device_count=await db.device_sessions.count_documents({"user_id": uid, "revoked": {"$ne": True}}),
        created_at=account["created_at"], last_seen=last[0].get("last_seen") if last else None,
    )
