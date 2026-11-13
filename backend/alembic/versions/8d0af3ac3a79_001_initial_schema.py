"""001 initial schema baseline

Revision ID: 8d0af3ac3a79
Revises:
Create Date: 2026-09-22 10:01:28.510942

This is the model-driven schema baseline. Originally it was a deliberate no-op
stamp that assumed ``Base.metadata.create_all`` had already been applied by
hand (the ``scripts/create_local_schema.py`` workflow) — which made
``alembic upgrade head`` fail on any database where that step had not run,
including production: the chain reached 002's ``ALTER TABLE trader_bids`` with
no ``trader_bids`` table at all.

It now builds the schema from the SQLAlchemy models themselves: every table in
``Base.metadata`` that does not exist yet is created complete with its
columns, defaults, constraints and indexes — including ``trader_bids`` with
``public_id``. Tables that already exist (and every row inside them) are left
untouched, so on an existing database the migration is a no-op and on an empty
one it bootstraps the full schema.

No destructive operations are performed.
"""
from typing import Sequence, Union

from alembic import context
from alembic import op

# revision identifiers, used by Alembic.
revision: str = '8d0af3ac3a79'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Offline mode (--sql) only renders DDL as text; create_all needs a live
    # connection to compare the metadata against the actual database state.
    if context.is_offline_mode():
        return
    import app.models  # noqa: F401  # registers every model on Base.metadata
    from app.core.database import Base
    from app.migration_guards import ensure_postgis_extension, ensure_supabase_roles

    # The model schema declares `traders.location` as geography(POINT, 4326).
    # `geography` is a PostGIS type, so a database without the extension
    # cannot create that column ("type \"geography\" does not exist"). Enable
    # it first; the step is idempotent and a no-op where PostGIS is already
    # installed (production).
    ensure_postgis_extension()

    # The privilege statements further down the chain name the Supabase
    # roles `anon` and `authenticated`. On a plain PostgreSQL database they
    # do not exist and the statement aborts the revision, so they are
    # created here — before any revision that needs them can run.
    ensure_supabase_roles()

    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    pass
