import asyncio
import os
import asyncpg

async def main():
    db_url = os.getenv("DATABASE_URL", "postgresql://user:password@host:5432/dbname")
    conn = await asyncpg.connect(db_url)
    try:
        await conn.execute("SET ROLE authenticated")
        # Now try to read scrape_error_logs, which is server-only and should be blocked for authenticated
        logs = await conn.fetch("SELECT * FROM public.scrape_error_logs")
        print("VULNERABILITY: Superuser SET ROLE didn't drop RLS bypass, returned", len(logs), "rows")
    except asyncpg.exceptions.InsufficientPrivilegeError as e:
        print("SAFE: SET ROLE authenticated properly dropped privileges. RLS applies!")
    finally:
        await conn.close()

asyncio.run(main())
