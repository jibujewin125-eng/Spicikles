"""help desk storage

Adds the tables behind the floating support widget:

* ``help_tickets`` — one row per submission from the widget. The sender is
  usually anonymous, so ``contact_email`` is stored verbatim; when the address
  matches an account, ``user_id`` links the ticket to it for administrator
  context (never as identity proof).
* ``help_replies`` — administrator answers on a ticket, with a record of
  whether the reply was successfully queued for email delivery.

Statuses are deliberately three: open -> answered -> closed, reopenable from
closed. Free-text input is bounded at the router; the table trusts none of it.

Revision ID: e8f9b2c4a6d7
Revises: d4e5f6a7b8c9
Create Date: 2026-10-17
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "e8f9b2c4a6d7"
down_revision: str = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None

TICKET_STATUSES = ("open", "answered", "closed")
TOPICS = (
    "cannot_sign_in",
    "lost_data",
    "two_factor_problem",
    "listing_or_trade_problem",
    "other",
)


def _in_list(column: str, values: tuple[str, ...]) -> str:
    rendered = ", ".join(f"'{v}'" for v in values)
    return f"{column} IN ({rendered})"


def upgrade() -> None:
    op.create_table(
        "help_tickets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("contact_email", sa.String(length=255), nullable=False),
        sa.Column("topic", sa.String(length=60), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="open", nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(_in_list("status", TICKET_STATUSES), name="ck_help_tickets_status"),
        sa.CheckConstraint(_in_list("topic", TOPICS), name="ck_help_tickets_topic"),
    )
    op.create_index("ix_help_tickets_contact_email", "help_tickets", ["contact_email"])
    op.create_index("ix_help_tickets_status", "help_tickets", ["status"])
    op.create_index("ix_help_tickets_created_at", "help_tickets", [sa.text("created_at DESC")])

    op.create_table(
        "help_replies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("ticket_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("email_sent", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["ticket_id"], ["help_tickets.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_help_replies_ticket_id", "help_replies", ["ticket_id"])


def downgrade() -> None:
    op.drop_index("ix_help_replies_ticket_id", table_name="help_replies")
    op.drop_table("help_replies")

    op.drop_index("ix_help_tickets_created_at", table_name="help_tickets")
    op.drop_index("ix_help_tickets_status", table_name="help_tickets")
    op.drop_index("ix_help_tickets_contact_email", table_name="help_tickets")
    op.drop_table("help_tickets")
