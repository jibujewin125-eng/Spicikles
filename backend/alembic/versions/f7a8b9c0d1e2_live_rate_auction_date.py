"""live rates auction date

Adds ``auction_date`` to ``live_rates`` so each rate is tied to the auction
day it came from rather than the UTC date it was scraped. This keeps the
live card, the history chart and the analytics tracker aligned on the same
price for the same auction day.

Existing rows are backfilled with the date portion of ``scraped_at``, and the
``WHERE auction_date IS NULL`` predicate keeps that backfill idempotent. The
column add itself is guarded via ``app.migration_guards`` so a database
bootstrapped by the model baseline (where the model already declares the
column) runs this migration as data work only.
"""

from alembic import op
import sqlalchemy as sa

from app.migration_guards import ensure_column, self_heal_baseline

revision: str = "f7a8b9c0d1e2"
down_revision: str = "c4d5e6f7a8b9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    # NOTE: the model declares auction_date with index=True, and the baseline
    # therefore already carries its index when bootstrapping fresh — nothing
    # to create here explicitly.
    ensure_column(
        "live_rates",
        sa.Column("auction_date", sa.Date(), nullable=True, index=True),
    )
    op.execute(
        "UPDATE public.live_rates SET auction_date = scraped_at::date "
        "WHERE auction_date IS NULL"
    )



def downgrade() -> None:
    op.drop_column("live_rates", "auction_date")
