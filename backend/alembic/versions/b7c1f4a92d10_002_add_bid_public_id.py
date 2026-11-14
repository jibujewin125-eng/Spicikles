"""add public_id to trader_bids

Bid identifiers were previously the internal UUID primary key, which meant the
raw id appeared in shareable URLs, in the header breadcrumb, and in publicly
served image filenames. This adds a short, non-sequential public reference and
backfills every existing row, so the internal UUID can stay server side.

Revision ID: b7c1f4a92d10
Revises: 8d0af3ac3a79
Create Date: 2026-09-27

Every schema step is guarded via ``app.migration_guards``: on a database
bootstrapped by the model baseline the column already exists as NOT NULL with
its unique index, so the migration reduces to the (empty) backfill and is safe
to run repeatedly.
"""

import secrets

import sqlalchemy as sa

from alembic import op
from app.migration_guards import ensure_column, ensure_index, self_heal_baseline

revision: str = "b7c1f4a92d10"
down_revision: str = "8d0af3ac3a79"
branch_labels = None
depends_on = None

_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz"


def _public_id() -> str:
    """16 chars from a 36 char alphabet: 62 bits, no dashes, URL safe."""
    return "".join(secrets.choice(_ALPHABET) for _ in range(16))


def upgrade():
    # If this database skipped the 001 baseline (stamped at this revision's
    # parent without ever executing it), trader_bids may not exist at all.
    # Re-asserting the model schema first makes the revision self-sufficient.
    self_heal_baseline()
    ensure_column(
        "trader_bids",
        sa.Column("public_id", sa.String(length=16), nullable=True),
    )

    # Backfill in Python so the values match the application's generator
    # exactly, including the uniqueness retry. Only still-NULL rows are
    # touched, so repeated runs leave already-backfilled data alone.
    connection = op.get_bind()
    existing = {
        row[0]
        for row in connection.execute(
            sa.text("SELECT public_id FROM trader_bids WHERE public_id IS NOT NULL")
        )
    }
    taken = set(existing)

    rows = connection.execute(
        sa.text("SELECT id FROM trader_bids WHERE public_id IS NULL")
    ).fetchall()
    for row in rows:
        candidate = _public_id()
        while candidate in taken:
            candidate = _public_id()
        taken.add(candidate)
        connection.execute(
            sa.text("UPDATE trader_bids SET public_id = :public_id WHERE id = :id"),
            {"public_id": candidate, "id": row[0]},
        )

    # Tighten NOT NULL only when the column is actually nullable; on a
    # freshly bootstrapped database the model already declares it non-null.
    columns = {c["name"]: c for c in sa.inspect(connection).get_columns("trader_bids")}
    if columns["public_id"].get("nullable"):
        op.alter_column("trader_bids", "public_id", nullable=False)

    # Matches the model: index=True + unique=True is a unique index.
    ensure_index("trader_bids", "ix_trader_bids_public_id", ["public_id"], unique=True)


def downgrade():
    op.drop_index("ix_trader_bids_public_id", table_name="trader_bids")
    op.drop_column("trader_bids", "public_id")
