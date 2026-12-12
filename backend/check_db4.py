import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def check():
    async with async_session_factory() as session:
        # Check alembic version
        result = await session.execute(text("SELECT version_num FROM alembic_version"))
        version = result.fetchone()
        print(f"Alembic version: {version}")

        # Check if conversations table exists
        result = await session.execute(
            text("""
            SELECT table_name FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name IN ('conversations', 'conversation_members')
        """)
        )
        tables = [row[0] for row in result.fetchall()]
        print(f"Conversation tables: {tables}")


asyncio.run(check())
