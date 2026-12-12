import asyncio
from app.core.database import async_session_factory
from sqlalchemy import text


async def check():
    async with async_session_factory() as session:
        # Check conversations table structure
        result = await session.execute(
            text("""
            SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns 
            WHERE table_name = 'conversations' 
            ORDER BY ordinal_position
        """)
        )
        cols = result.fetchall()
        print("Conversations table columns:")
        for col in cols:
            print(f"  {col[0]}: {col[1]} nullable={col[2]} default={col[3]}")

        # Check conversation_members
        result = await session.execute(
            text("""
            SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns 
            WHERE table_name = 'conversation_members' 
            ORDER BY ordinal_position
        """)
        )
        cols = result.fetchall()
        if cols:
            print("Conversation_members table columns:")
            for col in cols:
                print(f"  {col[0]}: {col[1]} nullable={col[2]} default={col[3]}")
        else:
            print("conversation_members table does not exist")

        # Check messages columns
        result = await session.execute(
            text("""
            SELECT column_name FROM information_schema.columns 
            WHERE table_name = 'messages' 
            ORDER BY ordinal_position
        """)
        )
        cols = [row[0] for row in result.fetchall()]
        print(f"Messages columns: {cols}")


import asyncio

asyncio.run(check())
