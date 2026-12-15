"""License key + device session primitives: secure generation, peppered hashing, normalisation."""

import hashlib
import hmac
import os
import re
import secrets
from datetime import datetime, timezone

# 32 unambiguous symbols (no 0/O/1/I) -> 16 chars = 80 bits of entropy.
KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
KEY_RE = re.compile(r"^[A-Z0-9]{16}$")

LICENSE_TYPES: dict[str, int | None] = {**{str(n): n for n in range(1, 11)}, "unlimited": None}


def now() -> datetime:
    return datetime.now(timezone.utc)


def _pepper() -> bytes:
    pepper = os.environ.get("LICENSE_PEPPER", "")
    if not pepper:
        raise RuntimeError("LICENSE_PEPPER is not configured")
    return pepper.encode()


def generate_key() -> str:
    raw = "".join(secrets.choice(KEY_ALPHABET) for _ in range(16))
    return "-".join(raw[i : i + 4] for i in range(0, 16, 4))


def normalize_key(value: str) -> str | None:
    """Uppercase, drop separators/whitespace; None when it can't be a key."""
    cleaned = re.sub(r"[^A-Za-z0-9]", "", value or "").upper()
    return cleaned if KEY_RE.match(cleaned) else None


def hash_key(normalized: str) -> str:
    return hmac.new(_pepper(), normalized.encode(), hashlib.sha256).hexdigest()


def new_device_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
