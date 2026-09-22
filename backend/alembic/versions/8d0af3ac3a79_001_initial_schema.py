"""001 initial schema baseline

Revision ID: 8d0af3ac3a79
Revises:
Create Date: 2026-09-22 10:01:28.510942

This is the baseline migration. The database schema already exists
(created via Base.metadata.create_all). This migration stamps the
current state so future migrations can be generated incrementally.

No destructive operations are performed — this is a no-op migration
that simply records the schema baseline.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '8d0af3ac3a79'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
