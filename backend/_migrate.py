import asyncio
import logging
from sqlalchemy import text
from app.core.database import async_session_factory

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("migrate")

MIGRATIONS = [
    {
        "check": "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'token_version'",
        "sql": "ALTER TABLE public.users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0",
        "desc": "Add token_version to public.users",
    },
]


async def run():
    async with async_session_factory() as db:
        for m in MIGRATIONS:
            r = await db.execute(text(m["check"]))
            if r.fetchone():
                logger.info(f"  ✓ {m['desc']} (already exists)")
            else:
                logger.info(f"  → {m['desc']}")
                await db.execute(text(m["sql"]))
                logger.info(f"  ✓ done")
        await db.commit()
        logger.info("All migrations complete")


asyncio.run(run())
