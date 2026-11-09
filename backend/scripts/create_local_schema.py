"""Build the local development schema from the SQLAlchemy models.

Why this exists
---------------
``alembic/versions/8d0af3ac3a79_001_initial_schema.py`` used to be a deliberate
no-op stamp: it assumed the schema had been applied by hand, so running
``alembic upgrade head`` against an empty database failed on the first
migration that touches a real table. The baseline is now a model-driven
bootstrap (and the incremental migrations are guarded in
``app.migration_guards``), so the chain is self-contained and safe on any
starting state. This script still exists because it builds the schema
directly from the models without Alembic's environment machinery.

So a fresh local database is built by:

1. ``create_all`` - writes the schema the models describe.
2. ``alembic stamp head`` - records that the database is at the head revision,
   because the models and the head migration describe the same schema.
   (Running ``alembic upgrade head`` also works on an empty database now; the
   stamp path simply skips the guarded migration bodies entirely.)

Note what this does and does not prove: it proves the models are internally
consistent and the application can start. It does **not** prove that the admin
migration, run as SQL against a pre-existing database, produces that same
schema. Verifying the migration itself is a separate exercise.

Usage:

    python scripts/create_local_schema.py
"""

import asyncio
import pathlib
import sys

# Allow running as ``python scripts/create_local_schema.py`` from the backend
# directory, where ``app`` is importable as a top-level package.
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from sqlalchemy import text

from app.core.database import Base, async_session_factory, engine

# Importing the models module registers every table on ``Base.metadata``.
import app.models  # noqa: F401


async def main() -> int:
    print("Creating schema from models...")

    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async with async_session_factory() as session:
        result = await session.execute(
            text(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema = 'public' ORDER BY table_name"
            )
        )
        tables = [row[0] for row in result]

    print(f"Created {len(tables)} tables:")
    for name in tables:
        print(f"  {name}")

    # The tables this project added for the admin console, called out explicitly
    # so their absence is obvious rather than something to discover later.
    admin_tables = {
        "admin_assignments",
        "audit_logs",
        "platform_settings",
        "feature_flags",
        "emergency_controls",
        "content_reports",
        "report_notes",
        "announcements",
    }
    missing = sorted(admin_tables - set(tables))
    if missing:
        print(f"\nWARNING: expected admin tables are missing: {missing}")
        return 1

    print("\nAll admin tables present.")
    print("Next: alembic stamp head")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))