"""
One-shot script: Wipe all users and seed 3 test accounts.
Run:  python _reset_users.py --confirm
DEV ONLY: refuses to run against non-local databases or without explicit flag.
"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_factory
from app.core.auth import hash_password
from app.models import User, Trader


def _seed_credentials():
    # F-17: never hardcode passwords. Read from env, require explicit values.
    return [
        {"email": "admin@spicikles.com", "password": os.getenv("SEED_ADMIN_PASSWORD", ""), "role": "admin"},
        {"email": "farmer@spicikles.com", "password": os.getenv("SEED_FARMER_PASSWORD", ""), "role": "farmer"},
        {"email": "trader@spicikles.com", "password": os.getenv("SEED_TRADER_PASSWORD", ""), "role": "trader", "store_name": "Kerala Spice Exports"},
    ]


async def reset():
    from app.core.config import settings

    # F-17: guard against production use.
    if "--confirm" not in sys.argv:
        print("Refusing: pass --confirm to run this destructive dev-only script.")
        sys.exit(1)
    db_url = settings.database_url.lower()
    if not any(h in db_url for h in ("localhost", "127.0.0.1", ":5432/spicikles")) or "prod" in db_url:
        print("Refusing: database URL does not look like a local dev database.")
        sys.exit(1)
    if os.getenv("ENV", "dev").lower() not in ("dev", "development", "test", "local"):
        print("Refusing: ENV is not a dev environment.")
        sys.exit(1)

    seeds = _seed_credentials()
    missing = [s["email"] for s in seeds if not s["password"] or len(s["password"]) < 12]
    if missing:
        print(f"Refusing: set SEED_*_PASSWORD (>=12 chars) for: {', '.join(missing)}")
        sys.exit(1)

    async with async_session_factory() as db:
        try:
            # ── Step 1: Delete all existing users ──
            result = await db.execute(text("DELETE FROM users"))
            deleted = result.rowcount
            print(f"  Deleted {deleted} user(s) and all cascaded data.")

            # ── Step 2: Seed fresh test accounts ──
            for acct in seeds:
                user = User(
                    id=uuid.uuid4(),
                    email=acct["email"],
                    password_hash=hash_password(acct["password"]),
                    role=acct["role"],
                )
                db.add(user)
                await db.flush()

                if acct["role"] == "trader" and acct.get("store_name"):
                    trader = Trader(
                        id=uuid.uuid4(),
                        user_id=user.id,
                        store_name=acct["store_name"],
                        verified=True,
                        zone="Kerala",
                    )
                    db.add(trader)

                print(f"  Created: {acct['email']}  ({acct['role']})")

            await db.commit()
            print("\nDone. Database reset complete.\n")

        except Exception as e:
            await db.rollback()
            print(f"\nERROR: {e}")
            raise


if __name__ == "__main__":
    asyncio.run(reset())
