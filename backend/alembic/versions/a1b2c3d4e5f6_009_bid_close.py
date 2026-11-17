"""close a bid when the deal behind it is done

A trader's bid used to have exactly two states: it was live until its
``active_until`` passed, and then it was expired. There was no way to
record that a deal had actually been made, so "this bid is over" and
"this bid traded" were the same thing and neither could be told from the
other.

This adds the missing state:

    trader_bids.closed_at              when the deal was closed
    trader_bids.closed_expression_id   the farmer it was made with

The bid row itself survives, so the trading record does - the bid
simply leaves the marketplace and cannot be re-activated.

``closed_expression_id`` is a plain reference rather than a foreign
key: ``bid_expressions`` already points back at ``trader_bids``, and a
second key between the same two tables would make the schema circular
(which the model baseline cannot create).
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op
from app.migration_guards import ensure_column, self_heal_baseline

revision: str = "a1b2c3d4e5f6"
down_revision: str = "f7a8b9c0d1e2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    ensure_column(
        "trader_bids",
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
    )
    ensure_column(
        "trader_bids",
        sa.Column(
            "closed_expression_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("trader_bids", "closed_expression_id")
    op.drop_column("trader_bids", "closed_at")
