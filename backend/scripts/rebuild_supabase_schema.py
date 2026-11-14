"""Rebuild the Supabase schema from the SQLAlchemy models.

Why a rebuild rather than an incremental change
-----------------------------------------------
The new project was created by running ``infrastructure/init.sql``, which
describes an **older** schema than the models. The models have since gained
suspension columns, the verification workflow, ``active_sessions`` and the whole
admin control center. ``create_all`` adds missing tables but will not add missing
*columns* to tables that already exist, so a partial migration would leave the
two definitions disagreeing in ways nothing would detect until a query failed.

The database was verified empty before this ran - every public table had zero
rows - so there is no data at stake in dropping and rebuilding.

Note that ``farmer_locations`` is deliberately NOT recreated: migration 002
dropped it as a privacy decision, farmer GPS is passed per-request and never
stored, and the models do not describe it.

Usage:

    python scripts/rebuild_supabase_schema.py --yes
"""

import argparse
import asyncio
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from sqlalchemy import text

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.core.database import Base, async_session_factory, engine

# Public tables this script owns. Supabase keeps other schemas (auth, storage,
# graphql_*, realtime, vault, extensions) and they must not be touched.
SCOPED_SCHEMA = "public"


async def current_tables() -> list[str]:
    async with async_session_factory() as session:
        rows = await session.execute(
            text(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema = :schema ORDER BY table_name"
            ),
            {"schema": SCOPED_SCHEMA},
        )
        return [row[0] for row in rows]


async def drop_all() -> None:
    async with engine.begin() as connection:
        await connection.execute(
            text(
                f"DO $$ DECLARE r record; BEGIN "
                f"  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = '{SCOPED_SCHEMA}' LOOP "
                f"    EXECUTE format('DROP TABLE IF EXISTS public.%I CASCADE', r.tablename); "
                f"  END LOOP; "
                f"END $$;"
            )
        )


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--yes",
        action="store_true",
        help="Required. Confirms that existing public tables may be dropped.",
    )
    args = parser.parse_args()

    if not args.yes:
        print(
            "Refusing to run without --yes: this drops every table in the public schema."
        )
        return 1

    before = await current_tables()
    print(f"Existing public tables ({len(before)}):")
    for name in before:
        print(f"  {name}")

    print("\nDropping...")
    await drop_all()

    after_drop = await current_tables()
    if after_drop:
        print(f"WARNING: tables still present after drop: {after_drop}")
        return 1

    print("Creating from models...")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    created = await current_tables()
    expected = sorted(Base.metadata.tables.keys())
    missing = sorted(set(expected) - set(created))
    extra = sorted(set(created) - set(expected))

    print(f"\nCreated {len(created)} tables.")
    if missing:
        print(f"ERROR: model tables missing from the database: {missing}")
        return 1
    if extra:
        print(f"Note: tables present but not in models: {extra}")

    print("\nEvery model table exists in the database.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
