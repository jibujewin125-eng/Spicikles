"""security audit run-1 revocation + hardening

Adds server-side JWT revocation, session binding, deletion marker and
duplicate-expression guard:

* users.token_version + users.deleted_at
* active_sessions.jti / refresh_token_hash / expires_at / revoked / user_agent
* unique constraint uq_bid_expression_farmer_bid on bid_expressions

Revision ID: d4e5f6a7b8c9
Revises: c3a9e21f7b40
Create Date: 2026-10-16

Every schema step is guarded via ``app.migration_guards``: on a database
bootstrapped by the model baseline these columns, indexes and the unique
constraint already exist, so this migration only runs its data statement.
"""

import sqlalchemy as sa

from alembic import op
from app.migration_guards import (
    ensure_column,
    ensure_index,
    ensure_unique_constraint,
    self_heal_baseline,
)

revision: str = "d4e5f6a7b8c9"
down_revision: str = "c3a9e21f7b40"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    ensure_column(
        "users",
        sa.Column("token_version", sa.Integer(), server_default="0", nullable=False),
    )
    ensure_column(
        "users", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True)
    )

    ensure_column(
        "active_sessions", sa.Column("jti", sa.String(length=64), nullable=True)
    )
    ensure_column(
        "active_sessions",
        sa.Column("refresh_token_hash", sa.String(length=64), nullable=True),
    )
    ensure_column(
        "active_sessions",
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    ensure_column(
        "active_sessions",
        sa.Column("revoked", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    ensure_column("active_sessions", sa.Column("user_agent", sa.Text(), nullable=True))
    ensure_index("active_sessions", "ix_active_sessions_jti", ["jti"], unique=True)
    ensure_index("active_sessions", "ix_active_sessions_user_id", ["user_id"])

    # Deduplicate any pre-existing duplicate expressions before adding
    # the constraint. Data-level and idempotent: it removes only exact
    # (farmer_id, trader_bid_id) duplicates beyond the first row, and on a
    # bootstrapped database carries no duplicates — it is a no-op.
    op.execute("""
        DELETE FROM bid_expressions a USING bid_expressions b
        WHERE a.id > b.id
          AND a.farmer_id = b.farmer_id
          AND a.trader_bid_id = b.trader_bid_id
    """)
    ensure_unique_constraint(
        "bid_expressions",
        "uq_bid_expression_farmer_bid",
        ["farmer_id", "trader_bid_id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_bid_expression_farmer_bid", "bid_expressions", type_="unique"
    )
    op.drop_index("ix_active_sessions_user_id", table_name="active_sessions")
    op.drop_index("ix_active_sessions_jti", table_name="active_sessions")
    op.drop_column("active_sessions", "user_agent")
    op.drop_column("active_sessions", "revoked")
    op.drop_column("active_sessions", "expires_at")
    op.drop_column("active_sessions", "refresh_token_hash")
    op.drop_column("active_sessions", "jti")
    op.drop_column("users", "deleted_at")
    op.drop_column("users", "token_version")
