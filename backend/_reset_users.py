"""
One-shot script: Wipe all users and seed 3 test accounts.
Run:  python _reset_users.py
Safe: uses existing models/config, no side effects beyond user data.
"""
import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_factory
from app.core.auth import hash_password
from app.models import User, Trader


SEED_USERS = [
    {
        "email": "admin@ispice.in",
        "password": "admin123",
        "role": "admin",
        "tier": "premium",
        "tokens_remaining": 100,
    },
    {
        "email": "farmer@ispice.in",
        "password": "farmer123",
        "role": "farmer",
        "tier": "premium",
        "tokens_remaining": 100,
    },
    {
        "email": "trader@ispice.in",
        "password": "trader123",
        "role": "trader",
        "tier": "premium",
        "tokens_remaining": 100,
        "store_name": "Kerala Spice Exports",
    },
]


async def reset():
    async with async_session_factory() as db:
        try:
            # ── Step 1: Delete all existing users ──
            result = await db.execute(text("DELETE FROM users"))
            deleted = result.rowcount
            print(f"  Deleted {deleted} user(s) and all cascaded data.")

            # ── Step 2: Seed fresh test accounts ──
            for acct in SEED_USERS:
                user = User(
                    id=uuid.uuid4(),
                    email=acct["email"],
                    password_hash=hash_password(acct["password"]),
                    role=acct["role"],
                    tier=acct["tier"],
                    tokens_remaining=acct["tokens_remaining"],
                    token_version=0,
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

                print(f"  Created: {acct['email']}  /  {acct['password']}  ({acct['role']})")

            await db.commit()
            print("\nDone. Database reset complete.\n")
            print("Test accounts:")
            print("  admin@ispice.in  / admin123   (admin)")
            print("  farmer@ispice.in / farmer123  (farmer)")
            print("  trader@ispice.in / trader123  (trader)")

        except Exception as e:
            await db.rollback()
            print(f"\nERROR: {e}")
            raise


if __name__ == "__main__":
    asyncio.run(reset())
