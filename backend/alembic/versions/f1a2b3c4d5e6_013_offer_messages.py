"""typed offer messages

Adds structured offer messages to chat threads, with an explicit offer state
machine (pending, accepted, countered, declined). Plain text messages keep
``message_type='text'`` and an empty ``offer`` payload.

Revision ID: f1a2b3c4d5e6
Revises: c5d6e7f8a9b0
Create Date: 2026-12-02
"""

import sqlalchemy as sa

from alembic import op
from app.migration_guards import ensure_column, self_heal_baseline

revision: str = "f1a2b3c4d5e6"
down_revision: str = "c5d6e7f8a9b0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()
    ensure_column(
        "messages",
        sa.Column("message_type", sa.String(20), nullable=False, server_default="text"),
    )
    ensure_column("messages", sa.Column("offer", sa.JSON(), nullable=True))
    ensure_column("messages", sa.Column("offer_status", sa.String(20), nullable=True))
    op.create_index(
        "ix_messages_type", "messages", ["message_type"], if_not_exists=True
    )


def downgrade() -> None:
    op.drop_index("ix_messages_type", table_name="messages", if_exists=True)
    op.drop_column("messages", "offer_status")
    op.drop_column("messages", "offer")
    op.drop_column("messages", "message_type")
