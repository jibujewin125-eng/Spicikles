import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def check():
    async with async_session_factory() as session:
        # Check messages columns
        result = await session.execute(
            text("""
            SELECT column_name FROM information_schema.columns 
            WHERE table_name = 'messages' 
            ORDER BY ordinal_position
        """)
        )
        cols = [row[0] for row in result.fetchall()]
        print(f"Messages columns ({len(cols)}): {cols}")


asyncio.run(check())
