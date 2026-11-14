"""trader city-level manual location

Adds the columns behind the "type your city" location upload for traders:

- ``location_method`` — ``'pin'`` (legacy precise point) or ``'city'``
  (coarse, manual entry).
- ``manual_city`` / ``manual_state`` / ``manual_country`` — canonical place
  names resolved SERVER-SIDE through OpenStreetMap Nominatim; the browser
  never submits coordinates, so the database cannot end up holding anything
  the trader did not type as text.
- ``manual_landmark_note`` — the optional human-context line ("4 km from
  Kottayam Junction railway station"), plain text, bounded in the router.
- ``location_updated_at`` — when the trader last changed their location.

When a trader switches to the city method, the precise ``location`` pin they
may have set before is OVERWRITTEN with the city's coarse centroid (2 decimal
places ≈ 1.1 km), so no precise coordinates survive anywhere on the server
once city-level sharing is on.

Revision ID: c4d5e6f7a8b9
Revises: b2c3d4e5f6a7
Create Date: 2026-10-23

Columns are added via ``app.migration_guards.ensure_column`` and the CHECK
constraint is name-guarded, so a database bootstrapped by the model baseline
(where the ``traders`` model already declares all of this) runs it as a
no-op. PostgreSQL has no ``ADD CONSTRAINT IF NOT EXISTS``, which is exactly
why the guard exists.
"""

import sqlalchemy as sa

from alembic import op
from app.migration_guards import (
    ensure_check_constraint,
    ensure_column,
    self_heal_baseline,
)

revision: str = "c4d5e6f7a8b9"
down_revision: str = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    ensure_column(
        "traders", sa.Column("location_method", sa.String(length=8), nullable=True)
    )
    ensure_column(
        "traders", sa.Column("manual_city", sa.String(length=120), nullable=True)
    )
    ensure_column(
        "traders", sa.Column("manual_state", sa.String(length=120), nullable=True)
    )
    ensure_column(
        "traders", sa.Column("manual_country", sa.String(length=80), nullable=True)
    )
    ensure_column(
        "traders",
        sa.Column("manual_landmark_note", sa.String(length=120), nullable=True),
    )
    ensure_column(
        "traders",
        sa.Column("location_updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    ensure_check_constraint(
        "traders",
        "ck_traders_location_method",
        "location_method IN ('pin', 'city')",
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE public.traders DROP CONSTRAINT IF EXISTS ck_traders_location_method"
    )
    op.drop_column("traders", "location_updated_at")
    op.drop_column("traders", "manual_landmark_note")
    op.drop_column("traders", "manual_country")
    op.drop_column("traders", "manual_state")
    op.drop_column("traders", "manual_city")
    op.drop_column("traders", "location_method")
