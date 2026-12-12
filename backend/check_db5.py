import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def check():
    async with async_session_factory() as session:
        # Check if conversations table exists
        result = await session.execute(
            text("""
            SELECT table_name FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = 'conversations'
        """)
        )
        tables = [row[0] for row in result.fetchall()]
        print(f"Conversations table exists: {len(tables) > 0}")

        # Also check all tables with 'conversation' in name
        result = await session.execute(
            text("""
            SELECT table_name FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name LIKE '%conversation%'
        """)
        )
        tables = [row[0] for row in result.fetchall()]
        print(f"Conversation-related tables: {tables}")


asyncio.run(check())
