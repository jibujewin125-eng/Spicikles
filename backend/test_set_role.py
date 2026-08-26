import asyncio
import asyncpg

async def main():
    conn = await asyncpg.connect("postgresql://postgres.tosvyitvlewkwzbueuqs:jewinjibu%402009@aws-1-ap-southeast-2.pooler.supabase.com:5432/postgres")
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
