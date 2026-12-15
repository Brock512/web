"""Shell-only helper (never served): mint license keys directly, e.g. for testing.
Usage: cd /app/backend && python make_test_keys.py <type 1-10|unlimited> [count] [--expired]"""

import asyncio
import sys
import uuid
from datetime import timedelta

from lib.db import db, ensure_indexes
from lib.security import LICENSE_TYPES, generate_key, hash_key, normalize_key, now


async def main() -> None:
    ltype = sys.argv[1]
    count = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 1
    expired = "--expired" in sys.argv
    await ensure_indexes()
    for _ in range(count):
        key = generate_key()
        norm = normalize_key(key)
        await db.licenses.insert_one({
            "id": str(uuid.uuid4()), "key_hash": hash_key(norm), "key_last4": norm[-4:], "license_type": ltype,
            "credits": LICENSE_TYPES[ltype], "status": "unused", "created_at": now(), "created_by": "cli",
            "expires_at": now() - timedelta(days=1) if expired else None, "device_limit": 1, "activated_devices": 0,
            "redeemed_by": None, "redeemed_at": None, "revoked_at": None,
        })
        print(key)


asyncio.run(main())
