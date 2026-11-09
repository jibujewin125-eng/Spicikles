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

The table comes from the SQLAlchemy models (``ensure_table`` refuses to invent
structure), so on a database bootstrapped by the model baseline this migration
only runs the privilege statements — which are idempotent by nature.
"""

from alembic import op

from app.migration_guards import ensure_index, ensure_table, self_heal_baseline

revision: str = "b2c3d4e5f6a7"
down_revision: str = "e8f9b2c4a6d7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    ensure_table("app_reviews")
    ensure_index("app_reviews", "ix_app_reviews_created_at", ["created_at DESC"])
    ensure_index("app_reviews", "ix_app_reviews_overall_rating", ["overall_rating"])

    # Server-only posture, matching 007_help_desk_rls.sql. Every statement is
    # naturally repeatable: REVOKE and ENABLE/FORCE ROW LEVEL SECURITY do not
    # duplicate.
    op.execute("REVOKE ALL ON TABLE public.app_reviews FROM anon, authenticated")
    op.execute("ALTER TABLE public.app_reviews ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE public.app_reviews FORCE  ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_app_reviews_overall_rating", table_name="app_reviews")
    op.drop_index("ix_app_reviews_created_at", table_name="app_reviews")
    op.drop_table("app_reviews")
