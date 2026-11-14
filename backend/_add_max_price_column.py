"""
Migration: Add max_price_per_kg column to live_rates table.
Run once: python _add_max_price_column.py
"""

import asyncio

from sqlalchemy import text

from app.core.database import async_session_factory


async def migrate():
    async with async_session_factory() as db:
        # Check if column already exists
        result = await db.execute(
            text(
                "SELECT EXISTS (SELECT 1 FROM information_schema.columns "
                "WHERE table_name = 'live_rates' AND column_name = 'max_price_per_kg')"
            )
        )
        exists = result.scalar()

        if exists:
            print("Column max_price_per_kg already exists — skipping.")
        else:
            await db.execute(
                text("ALTER TABLE live_rates ADD COLUMN max_price_per_kg NUMERIC(12,2)")
            )
            await db.commit()
            print("Added max_price_per_kg column to live_rates.")

        # Backfill existing rows: set max_price = price_per_kg
        result = await db.execute(
            text(
                "UPDATE live_rates SET max_price_per_kg = price_per_kg WHERE max_price_per_kg IS NULL"
            )
        )
        await db.commit()
        print(
            f"Backfilled {result.rowcount} existing rows with max_price_per_kg = price_per_kg."
        )


if __name__ == "__main__":
    asyncio.run(migrate())
