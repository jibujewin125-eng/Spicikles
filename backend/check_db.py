import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def check():
    async with async_session_factory() as session:
        # Check if conversations table exists
        result = await session.execute(
            text("""
            SELECT table_name FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name IN ('conversations', 'conversation_members')
        """)
        )
        tables = [row[0] for row in result.fetchall()]
        print("Tables found:", tables)

        # Check messages columns
        result = await session.execute(
            text("""
            SELECT column_name FROM information_schema.columns 
            WHERE table_name = 'messages' AND column_name IN ('client_message_id', 'edited_at', 'deleted_at')
        """)
        )
        cols = [row[0] for row in result.fetchall()]
        print("Message columns:", cols)


asyncio.run(check())
