"""security audit run-1 revocation + hardening

Adds server-side JWT revocation, session binding, deletion marker and
duplicate-expression guard:

* users.token_version + users.deleted_at
* active_sessions.jti / refresh_token_hash / expires_at / revoked / user_agent
* unique constraint uq_bid_expression_farmer_bid on bid_expressions

Revision ID: d4e5f6a7b8c9
Revises: c3a9e21f7b40
Create Date: 2026-10-16
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "d4e5f6a7b8c9"
down_revision: str = "c3a9e21f7b40"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("token_version", sa.Integer(), server_default="0", nullable=False))
    op.add_column("users", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))

    op.add_column("active_sessions", sa.Column("jti", sa.String(length=64), nullable=True))
    op.add_column("active_sessions", sa.Column("refresh_token_hash", sa.String(length=64), nullable=True))
    op.add_column("active_sessions", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("active_sessions", sa.Column("revoked", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("active_sessions", sa.Column("user_agent", sa.Text(), nullable=True))
    op.create_index("ix_active_sessions_jti", "active_sessions", ["jti"], unique=True)
    op.create_index("ix_active_sessions_user_id", "active_sessions", ["user_id"])

    # Deduplicate any pre-existing duplicate expressions before adding constraint
    op.execute("""
        DELETE FROM bid_expressions a USING bid_expressions b
        WHERE a.id > b.id
          AND a.farmer_id = b.farmer_id
          AND a.trader_bid_id = b.trader_bid_id
    """)
    op.create_unique_constraint(
        "uq_bid_expression_farmer_bid",
        "bid_expressions",
        ["farmer_id", "trader_bid_id"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_bid_expression_farmer_bid", "bid_expressions", type_="unique")
    op.drop_index("ix_active_sessions_user_id", table_name="active_sessions")
    op.drop_index("ix_active_sessions_jti", table_name="active_sessions")
    op.drop_column("active_sessions", "user_agent")
    op.drop_column("active_sessions", "revoked")
    op.drop_column("active_sessions", "expires_at")
    op.drop_column("active_sessions", "refresh_token_hash")
    op.drop_column("active_sessions", "jti")
    op.drop_column("users", "deleted_at")
    op.drop_column("users", "token_version")
