import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def check():
    async with async_session_factory() as db:
        print("=== Tables in public schema ===")
        r = await db.execute(
            text(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
            )
        )
        for c in r.fetchall():
            print(f"  {c[0]}")

        print("\n=== public.users columns ===")
        r = await db.execute(
            text(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' ORDER BY ordinal_position"
            )
        )
        cols = r.fetchall()
        if cols:
            for c in cols:
                print(f"  {c[0]:20} {c[1]}")
        else:
            print("  (table does not exist in public schema)")

        print("\n=== search_path ===")
        r = await db.execute(text("SHOW search_path"))
        for c in r.fetchall():
            print(f"  {c[0]}")


asyncio.run(check())
