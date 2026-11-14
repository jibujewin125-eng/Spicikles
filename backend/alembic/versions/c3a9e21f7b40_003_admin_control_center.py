"""admin control center foundations

Adds the storage the administrative control centre needs:

* ``admin_assignments`` — the six administrative roles. Deliberately a separate
  table: ``users.role`` keeps its existing farmer/trader/admin CHECK constraint,
  so registration validation, ``require_role()`` call sites, the sidebar nav and
  the login redirects are all untouched.
* ``audit_logs`` — append-only record of consequential administrative actions.
  Protected by a trigger, not only by revoked grants, because the application
  connects as the table owner and a plain REVOKE would not bind it.
* ``platform_settings`` / ``feature_flags`` — versioned, runtime-editable
  configuration with a real effect on application behaviour.
* ``emergency_controls`` — enforced platform-wide by middleware.
* ``content_reports`` / ``report_notes`` — trust and safety workflow.
* ``users`` suspension columns — reversible enforcement. No rows are deleted.

DDL is intentionally non-concurrent: the configured database is reached through
a transaction-mode connection pooler, which rejects CREATE INDEX CONCURRENTLY.

Revision ID: c3a9e21f7b40
Revises: b7c1f4a92d10
Create Date: 2026-10-15

Every schema step is guarded via ``app.migration_guards``. The tables are
created straight from the SQLAlchemy models (``ensure_table`` refuses to
invent structure not defined there), and the ``users``/``traders`` column
adds, foreign keys and the ``traders`` verification CHECK are name-guarded.
On a database bootstrapped by the model baseline this migration therefore
reduces to the append-only trigger, the verification backfill and the
configuration seeds — all repeatable.
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op
from app.migration_guards import (
    ensure_check_constraint,
    ensure_column,
    ensure_foreign_key,
    ensure_index,
    ensure_table,
    ensure_trigger,
    self_heal_baseline,
)

revision: str = "c3a9e21f7b40"
down_revision: str = "b7c1f4a92d10"
branch_labels = None
depends_on = None

# Workflow states for trader verification. ``traders.verified`` remains the
# single enforcement flag (traders.py blocks bidding when it is false); it is
# set true only when this reaches 'approved'.
VERIFICATION_STATUSES = ("pending", "in_review", "needs_info", "approved", "rejected")


def upgrade() -> None:
    self_heal_baseline()

    # ------------------------------------------------------------------
    # 1. users — reversible suspension
    # ------------------------------------------------------------------
    ensure_column(
        "users", sa.Column("suspended_at", sa.DateTime(timezone=True), nullable=True)
    )
    ensure_column("users", sa.Column("suspension_reason", sa.Text(), nullable=True))
    ensure_column(
        "users",
        sa.Column("suspension_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    ensure_column(
        "users",
        sa.Column("suspended_by", postgresql.UUID(as_uuid=True), nullable=True),
    )
    ensure_foreign_key(
        "users",
        "fk_users_suspended_by_users",
        ["suspended_by"],
        "users",
        ["id"],
        ondelete="SET NULL",
    )

    # ------------------------------------------------------------------
    # 2. admin control-centre tables — straight from the models
    # ------------------------------------------------------------------
    ensure_table("admin_assignments")
    ensure_index("admin_assignments", "ix_admin_assignments_role", ["admin_role"])

    # ------------------------------------------------------------------
    # 3. audit_logs — model table + append-only enforcement. A trigger is
    #    used rather than a REVOKE because the application connects as the
    #    owning role; GRANT/REVOKE would not stop it.
    # ------------------------------------------------------------------
    ensure_table("audit_logs")
    ensure_index("audit_logs", "ix_audit_logs_created_at", ["created_at DESC"])
    ensure_index("audit_logs", "ix_audit_logs_actor_id", ["actor_id"])
    ensure_index("audit_logs", "ix_audit_logs_action", ["action"])
    ensure_index("audit_logs", "ix_audit_logs_entity", ["entity_type", "entity_id"])

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
        RETURNS trigger
        LANGUAGE plpgsql
        SET search_path = ''
        AS $$
        BEGIN
            RAISE EXCEPTION 'audit_logs is append-only: % is not permitted', TG_OP
                USING ERRCODE = 'insufficient_privilege';
        END;
        $$;
        """
    )
    ensure_trigger(
        "trg_audit_logs_append_only",
        "public.audit_logs",
        """
        CREATE TRIGGER trg_audit_logs_append_only
        BEFORE UPDATE OR DELETE ON public.audit_logs
        FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();
        """,
    )

    # ------------------------------------------------------------------
    # 4./5./6. settings, flags, emergency controls — model tables
    # ------------------------------------------------------------------
    ensure_table("platform_settings")
    ensure_index("platform_settings", "ix_platform_settings_category", ["category"])

    ensure_table("feature_flags")

    ensure_table("emergency_controls")

    # ------------------------------------------------------------------
    # 7. content_reports + report_notes — model tables
    # ------------------------------------------------------------------
    ensure_table("content_reports")
    ensure_index("content_reports", "ix_content_reports_status", ["status"])
    ensure_index(
        "content_reports", "ix_content_reports_subject", ["subject_type", "subject_id"]
    )
    ensure_index("content_reports", "ix_content_reports_assigned_to", ["assigned_to"])
    ensure_index(
        "content_reports", "ix_content_reports_created_at", ["created_at DESC"]
    )

    ensure_table("report_notes")
    ensure_index("report_notes", "ix_report_notes_report_id", ["report_id"])

    # ------------------------------------------------------------------
    # 8. announcements — model table
    # ------------------------------------------------------------------
    ensure_table("announcements")
    ensure_index("announcements", "ix_announcements_created_at", ["created_at DESC"])
    ensure_index("announcements", "ix_announcements_published", ["published"])

    # ------------------------------------------------------------------
    # 9. traders — verification workflow state
    # ------------------------------------------------------------------
    # ``verified`` stays the enforcement flag so the bid gate and existing RLS
    # policies keep working unchanged; this column carries the richer workflow.
    ensure_column(
        "traders",
        sa.Column(
            "verification_status",
            sa.String(length=20),
            server_default="pending",
            nullable=False,
        ),
    )
    ensure_column("traders", sa.Column("verification_note", sa.Text(), nullable=True))
    ensure_column(
        "traders", sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True)
    )
    ensure_column(
        "traders",
        sa.Column("verified_by", postgresql.UUID(as_uuid=True), nullable=True),
    )
    ensure_foreign_key(
        "traders",
        "fk_traders_verified_by_users",
        ["verified_by"],
        "users",
        ["id"],
        ondelete="SET NULL",
    )
    ensure_check_constraint(
        "traders",
        "ck_traders_verification_status",
        "verification_status IN ('pending', 'in_review', 'needs_info', 'approved', 'rejected')",
    )
    # Backfill: existing verified traders are approved, everyone else is
    # pending. Idempotent by predicate — a second run updates nothing.
    op.execute(
        "UPDATE traders SET verification_status = 'approved' WHERE verified IS TRUE"
    )
    ensure_index("traders", "ix_traders_verification_status", ["verification_status"])

    # ------------------------------------------------------------------
    # 10. Seed configuration
    # ------------------------------------------------------------------
    op.execute(
        """
        INSERT INTO feature_flags (key, enabled, name, description, category) VALUES
            ('trader_discovery_map', TRUE,  'Trader discovery map',
             'Lets farmers find verified traders. When off, the discovery endpoint refuses with FEATURE_DISABLED.', 'marketplace'),
            ('farmer_profit_analyser', TRUE, 'Profit analyser',
             'Farmer-facing profit analysis tool. When off, the profit endpoints refuse with FEATURE_DISABLED, so the tool and its history are both out of reach.', 'farmer_tools')
        ON CONFLICT (key) DO NOTHING;
        """
    )
    op.execute(
        """
        INSERT INTO platform_settings (key, value, value_type, category, description, is_public, version) VALUES
            ('platform.display_name', '"Spicikles"'::jsonb, 'string', 'general',
             'Platform name. Shown in the site footer and returned by GET /public/settings.', TRUE, 1),
            ('platform.support_email', '"hello@spicikles.com"'::jsonb, 'string', 'general',
             'Support address. Shown in the site footer and returned by GET /public/settings.', TRUE, 1),
            ('marketplace.bid_max_active_days', '30'::jsonb, 'integer', 'marketplace',
             'Maximum number of days a trader bid may remain active. Enforced when a listing is created. Range 1-365.', FALSE, 1),
            ('verification.auto_approve', 'false'::jsonb, 'boolean', 'verification',
             'When enabled, newly registered traders are approved on creation. Enforced during registration. Intended for testing only.', FALSE, 1),
            ('security.session_idle_timeout_minutes', '30'::jsonb, 'integer', 'security',
             'Lifetime of newly issued access tokens, in minutes. Enforced at sign-in, two-factor sign-in and refresh. Range 5-1440.', FALSE, 1)
        ON CONFLICT (key) DO NOTHING;
        """
    )
    op.execute(
        """
        INSERT INTO emergency_controls (key, active) VALUES
            ('maintenance_mode', FALSE),
            ('new_listings_paused', FALSE),
            ('bidding_paused', FALSE)
        ON CONFLICT (key) DO NOTHING;
        """
    )


def downgrade() -> None:
    op.drop_index("ix_announcements_published", table_name="announcements")
    op.drop_index("ix_announcements_created_at", table_name="announcements")
    op.drop_table("announcements")

    op.drop_index("ix_traders_verification_status", table_name="traders")
    op.drop_constraint("ck_traders_verification_status", "traders", type_="check")
    op.drop_constraint("fk_traders_verified_by_users", "traders", type_="foreignkey")
    op.drop_column("traders", "verified_by")
    op.drop_column("traders", "verified_at")
    op.drop_column("traders", "verification_note")
    op.drop_column("traders", "verification_status")

    op.drop_index("ix_report_notes_report_id", table_name="report_notes")
    op.drop_table("report_notes")

    op.drop_index("ix_content_reports_created_at", table_name="content_reports")
    op.drop_index("ix_content_reports_assigned_to", table_name="content_reports")
    op.drop_index("ix_content_reports_subject", table_name="content_reports")
    op.drop_index("ix_content_reports_status", table_name="content_reports")
    op.drop_table("content_reports")

    op.drop_table("emergency_controls")
    op.drop_table("feature_flags")

    op.drop_index("ix_platform_settings_category", table_name="platform_settings")
    op.drop_table("platform_settings")

    op.execute("DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON public.audit_logs")
    op.execute("DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation()")
    op.drop_index("ix_audit_logs_entity", table_name="audit_logs")
    op.drop_index("ix_audit_logs_action", table_name="audit_logs")
    op.drop_index("ix_audit_logs_actor_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_created_at", table_name="audit_logs")
    op.drop_table("audit_logs")

    op.drop_index("ix_admin_assignments_role", table_name="admin_assignments")
    op.drop_table("admin_assignments")

    op.drop_constraint("fk_users_suspended_by_users", "users", type_="foreignkey")
    op.drop_column("users", "suspended_by")
    op.drop_column("users", "suspension_expires_at")
    op.drop_column("users", "suspension_reason")
    op.drop_column("users", "suspended_at")
