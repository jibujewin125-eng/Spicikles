import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def check():
    async with async_session_factory() as session:
        result = await session.execute(
            text(
                "SELECT current_database(), inet_server_addr() as host, inet_server_port() as port"
            )
        )
        row = result.fetchone()
        print(f"Database: {row[0]}, Host: {row[1]}, Port: {row[2]}")

        result = await session.execute(
            text(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
            )
        )
        tables = [row[0] for row in result.fetchall()]
        print(f"Tables ({len(tables)}): {tables[:30]}")


asyncio.run(check())
