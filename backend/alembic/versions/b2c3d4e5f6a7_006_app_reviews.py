"""app review & rating storage

Adds ``app_reviews``, the table behind the in-app "Rate the app" page. One row
per account, editable in place: ``overall_rating`` 1-5 with a CHECK, optional
free-text ``comment`` bounded at the router.

The table is server-only in the support-desk sense (007_help_desk_rls.sql): the
API talks to it over its privileged connection, a browser never touches the
database directly, so the posture is REVOKE + ENABLE + FORCE with deliberately
no policy — deny by default. Reading aggregates is further gated inside the API
on the ``reviews.read`` administrative permission.

Revision ID: b2c3d4e5f6a7
Revises: e8f9b2c4a6d7
Create Date: 2026-10-22
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "b2c3d4e5f6a7"
down_revision: str = "e8f9b2c4a6d7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "app_reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False, unique=True),
        sa.Column("overall_rating", sa.Integer(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint("overall_rating BETWEEN 1 AND 5", name="ck_app_reviews_rating"),
    )
    op.create_index("ix_app_reviews_created_at", "app_reviews", [sa.text("created_at DESC")])
    op.create_index("ix_app_reviews_overall_rating", "app_reviews", ["overall_rating"])

    # Server-only posture, matching 007_help_desk_rls.sql.
    op.execute("REVOKE ALL ON TABLE public.app_reviews FROM anon, authenticated")
    op.execute("ALTER TABLE public.app_reviews ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE public.app_reviews FORCE  ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_app_reviews_overall_rating", table_name="app_reviews")
    op.drop_index("ix_app_reviews_created_at", table_name="app_reviews")
    op.drop_table("app_reviews")
