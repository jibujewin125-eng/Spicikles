"""email and notification infrastructure

Adds the server-only tables behind centralized email delivery, delivery
tracking, category preferences, Web Push subscriptions, the notification
outbox, admin alerts and in-app issue reports.

Every table follows the project's server-only posture: REVOKE from
anon/authenticated, ENABLE + FORCE ROW LEVEL SECURITY, no policies. The
application role must have BYPASSRLS (see MIGRATION_RUNBOOK.md).

Revision ID: d4a7e9b2c6f1
Revises: b1f6e2d9c4a7
Create Date: 2026-12-01
"""

from alembic import op
from app.migration_guards import ensure_table, self_heal_baseline

revision: str = "d4a7e9b2c6f1"
down_revision: str = "b1f6e2d9c4a7"
branch_labels = None
depends_on = None

TABLES = (
    "email_logs",
    "email_events",
    "email_preferences",
    "push_subscriptions",
    "notification_outbox",
    "notification_logs",
    "admin_alerts",
    "issue_reports",
)


def upgrade() -> None:
    self_heal_baseline()
    for table in TABLES:
        ensure_table(table)

    op.execute(
        """
        DO $$
        DECLARE
            role_name text;
            table_name text;
        BEGIN
            FOREACH table_name IN ARRAY ARRAY['email_logs','email_events',
                'email_preferences','push_subscriptions','notification_outbox',
                'notification_logs','admin_alerts','issue_reports'] LOOP
                FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
                    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
                        EXECUTE format(
                            'REVOKE ALL ON TABLE public.%I FROM %I', table_name, role_name
                        );
                    END IF;
                END LOOP;
                EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
                EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', table_name);
            END LOOP;
        END $$;
        """
    )


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
