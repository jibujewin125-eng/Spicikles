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

Both tables come from the SQLAlchemy models (``ensure_table`` refuses to
invent structure), so this migration is a no-op on a database bootstrapped by
the model baseline.
"""

from alembic import op

from app.migration_guards import ensure_index, ensure_table, self_heal_baseline

revision: str = "e8f9b2c4a6d7"
down_revision: str = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    ensure_table("help_tickets")
    ensure_index("help_tickets", "ix_help_tickets_contact_email", ["contact_email"])
    ensure_index("help_tickets", "ix_help_tickets_status", ["status"])
    ensure_index("help_tickets", "ix_help_tickets_created_at", ["created_at DESC"])

    ensure_table("help_replies")
    ensure_index("help_replies", "ix_help_replies_ticket_id", ["ticket_id"])


def downgrade() -> None:
    op.drop_index("ix_help_replies_ticket_id", table_name="help_replies")
    op.drop_table("help_replies")

    op.drop_index("ix_help_tickets_created_at", table_name="help_tickets")
    op.drop_index("ix_help_tickets_status", table_name="help_tickets")
    op.drop_index("ix_help_tickets_contact_email", table_name="help_tickets")
    op.drop_table("help_tickets")
