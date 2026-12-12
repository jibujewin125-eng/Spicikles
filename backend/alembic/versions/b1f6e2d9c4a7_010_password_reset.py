"""single-use password reset tokens

Adds ``password_reset_tokens``, the server-side half of the forgot-password
flow. Only a SHA-256 digest of each token is stored, together with its expiry
and the timestamp at which it was consumed. The plaintext token is emailed
once and never written to the database, a log line or an API response.

The table is server-only in the same sense as ``app_reviews``: the API talks
to it over its privileged connection, a browser never touches it directly,
so the posture is REVOKE + ENABLE + FORCE with deliberately no policy — deny
by default. The application always supplies RLS claims through ``get_db``.

Revision ID: b1f6e2d9c4a7
Revises: a1b2c3d4e5f6
Create Date: 2026-11-28
"""

from alembic import op
from app.migration_guards import (
    ensure_index,
    ensure_table,
    ensure_unique_constraint,
    self_heal_baseline,
)

revision: str = "b1f6e2d9c4a7"
down_revision: str = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    # Table, columns, indexes and the unique constraint come from the model.
    ensure_table("password_reset_tokens")
    ensure_index(
        "password_reset_tokens", "ix_password_reset_user_unused", ["user_id", "used_at"]
    )
    ensure_unique_constraint(
        "password_reset_tokens", "uq_password_reset_token_hash", ["token_hash"]
    )

    # Same server-only posture as 006_app_reviews. Each statement is naturally
    # repeatable and the role check avoids aborting on a plain PostgreSQL that
    # does not have the Supabase roles.
    op.execute(
        """
        DO $$
        DECLARE
            role_name text;
        BEGIN
            FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
                    EXECUTE format(
                        'REVOKE ALL ON TABLE public.password_reset_tokens FROM %I',
                        role_name
                    );
                END IF;
            END LOOP;
        END $$;
        """
    )
    op.execute("ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE public.password_reset_tokens FORCE  ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("password_reset_tokens")
