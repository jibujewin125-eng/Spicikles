"""live rates auction date

Adds ``auction_date`` to ``live_rates`` so each rate is tied to the auction
day it came from rather than the UTC date it was scraped. This keeps the
live card, the history chart and the analytics tracker aligned on the same
price for the same auction day.

Existing rows are backfilled with the date portion of ``scraped_at``.
"""

from alembic import op
import sqlalchemy as sa

revision: str = "f7a8b9c0d1e2"
down_revision: str = "c4d5e6f7a8b9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "live_rates",
        sa.Column("auction_date", sa.Date(), nullable=True, index=True),
    )
    op.execute(
        "UPDATE public.live_rates SET auction_date = scraped_at::date "
        "WHERE auction_date IS NULL"
    )


def downgrade() -> None:
    op.drop_column("live_rates", "auction_date")
