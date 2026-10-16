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
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "c3a9e21f7b40"
down_revision: str = "b7c1f4a92d10"
branch_labels = None
depends_on = None


# The six administrative roles. super_admin is the only role that may grant or
# revoke administrative access, and it cannot be self-assigned.
ADMIN_ROLES = (
    "super_admin",
    "admin",
    "verification_officer",
    "marketplace_ops",
    "support_officer",
    "analyst",
)

# Workflow states for trader verification. ``traders.verified`` remains the
# single enforcement flag (traders.py blocks bidding when it is false); it is
# set true only when this reaches 'approved'.
VERIFICATION_STATUSES = ("pending", "in_review", "needs_info", "approved", "rejected")

REPORT_STATUSES = ("open", "investigating", "awaiting_info", "resolved", "closed")

REPORT_CATEGORIES = (
    "suspicious_listing",
    "misleading_information",
    "impersonation",
    "abusive_conduct",
    "verification_concern",
    "trading_dispute",
    "platform_misuse",
    "other",
)

EMERGENCY_KEYS = ("maintenance_mode", "new_listings_paused", "bidding_paused")


def _in_list(column: str, values: tuple[str, ...]) -> str:
    rendered = ", ".join(f"'{v}'" for v in values)
    return f"{column} IN ({rendered})"


def upgrade() -> None:
    # ------------------------------------------------------------------
    # 1. users — reversible suspension
    # ------------------------------------------------------------------
    op.add_column("users", sa.Column("suspended_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("suspension_reason", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("suspension_expires_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "users",
        sa.Column("suspended_by", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_users_suspended_by_users",
        "users",
        "users",
        ["suspended_by"],
        ["id"],
        ondelete="SET NULL",
    )

    # ------------------------------------------------------------------
    # 2. admin_assignments
    # ------------------------------------------------------------------
    op.create_table(
        "admin_assignments",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("admin_role", sa.String(length=40), nullable=False),
        sa.Column("granted_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("granted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["granted_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(_in_list("admin_role", ADMIN_ROLES), name="ck_admin_assignments_role"),
    )
    op.create_index("ix_admin_assignments_role", "admin_assignments", ["admin_role"])

    # ------------------------------------------------------------------
    # 3. audit_logs
    # ------------------------------------------------------------------
    op.create_table(
        "audit_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("actor_email", sa.String(length=255), nullable=True),
        sa.Column("actor_role", sa.String(length=40), nullable=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("entity_type", sa.String(length=60), nullable=True),
        sa.Column("entity_id", sa.String(length=120), nullable=True),
        sa.Column("outcome", sa.String(length=20), server_default="success", nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("before_state", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("after_state", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("context", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=True),
        sa.Column("ip_address", sa.String(length=45), nullable=True),
        sa.Column("user_agent", sa.String(length=400), nullable=True),
        # Deliberately NO foreign key on actor_id. Two reasons:
        #   1. An FK with ON DELETE SET NULL would issue an UPDATE against this
        #      table, which the append-only trigger below would reject, making
        #      user deletion impossible.
        #   2. An audit record must outlive the account it refers to. actor_email
        #      is denormalised for exactly that reason.
        sa.CheckConstraint("outcome IN ('success', 'failure', 'denied')", name="ck_audit_logs_outcome"),
    )
    op.create_index("ix_audit_logs_created_at", "audit_logs", [sa.text("created_at DESC")])
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_entity", "audit_logs", ["entity_type", "entity_id"])

    # Append-only enforcement. A trigger is used rather than a REVOKE because the
    # application connects as the owning role; GRANT/REVOKE would not stop it.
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
    op.execute(
        """
        CREATE TRIGGER trg_audit_logs_append_only
        BEFORE UPDATE OR DELETE ON public.audit_logs
        FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();
        """
    )

    # ------------------------------------------------------------------
    # 4. platform_settings
    # ------------------------------------------------------------------
    op.create_table(
        "platform_settings",
        sa.Column("key", sa.String(length=120), primary_key=True),
        sa.Column("value", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("value_type", sa.String(length=20), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("is_public", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("value_type IN ('string', 'integer', 'boolean', 'json')", name="ck_platform_settings_type"),
    )
    op.create_index("ix_platform_settings_category", "platform_settings", ["category"])

    # ------------------------------------------------------------------
    # 5. feature_flags
    # ------------------------------------------------------------------
    op.create_table(
        "feature_flags",
        sa.Column("key", sa.String(length=80), primary_key=True),
        sa.Column("enabled", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
    )

    # ------------------------------------------------------------------
    # 6. emergency_controls
    # ------------------------------------------------------------------
    op.create_table(
        "emergency_controls",
        sa.Column("key", sa.String(length=60), primary_key=True),
        sa.Column("active", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("activated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["activated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(_in_list("key", EMERGENCY_KEYS), name="ck_emergency_controls_key"),
    )

    # ------------------------------------------------------------------
    # 7. content_reports + report_notes
    # ------------------------------------------------------------------
    op.create_table(
        "content_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reporter_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("subject_type", sa.String(length=40), nullable=False),
        sa.Column("subject_id", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="open", nullable=False),
        sa.Column("severity", sa.String(length=20), server_default="normal", nullable=False),
        sa.Column("assigned_to", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("resolution", sa.Text(), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["assigned_to"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(_in_list("category", REPORT_CATEGORIES), name="ck_content_reports_category"),
        sa.CheckConstraint(_in_list("status", REPORT_STATUSES), name="ck_content_reports_status"),
        sa.CheckConstraint(
            "subject_type IN ('user', 'trader', 'trader_bid', 'bid_expression', 'message', 'other')",
            name="ck_content_reports_subject_type",
        ),
        sa.CheckConstraint("severity IN ('low', 'normal', 'high', 'critical')", name="ck_content_reports_severity"),
    )
    op.create_index("ix_content_reports_status", "content_reports", ["status"])
    op.create_index("ix_content_reports_subject", "content_reports", ["subject_type", "subject_id"])
    op.create_index("ix_content_reports_assigned_to", "content_reports", ["assigned_to"])
    op.create_index("ix_content_reports_created_at", "content_reports", [sa.text("created_at DESC")])

    op.create_table(
        "report_notes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("report_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("is_internal", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["content_reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_report_notes_report_id", "report_notes", ["report_id"])

    # ------------------------------------------------------------------
    # 8. announcements
    # ------------------------------------------------------------------
    # The announcement is the record of what was broadcast and to whom; delivery
    # happens by inserting real notification rows, so an announcement genuinely
    # arrives in each recipient's notification list rather than only appearing on
    # an administrator's screen.
    op.create_table(
        "announcements",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("audience", sa.String(length=30), nullable=False),
        sa.Column("severity", sa.String(length=20), server_default="info", nullable=False),
        sa.Column("published", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recipient_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(
            "audience IN ('all', 'farmers', 'traders', 'admins')",
            name="ck_announcements_audience",
        ),
        sa.CheckConstraint(
            "severity IN ('info', 'warning', 'critical')",
            name="ck_announcements_severity",
        ),
    )
    op.create_index("ix_announcements_created_at", "announcements", [sa.text("created_at DESC")])
    op.create_index("ix_announcements_published", "announcements", ["published"])

    # ------------------------------------------------------------------
    # 9. traders — verification workflow state
    # ------------------------------------------------------------------
    # ``verified`` stays the enforcement flag so the bid gate and existing RLS
    # policies keep working unchanged; this column carries the richer workflow.
    op.add_column(
        "traders",
        sa.Column("verification_status", sa.String(length=20), server_default="pending", nullable=False),
    )
    op.add_column("traders", sa.Column("verification_note", sa.Text(), nullable=True))
    op.add_column("traders", sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("traders", sa.Column("verified_by", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_traders_verified_by_users",
        "traders",
        "users",
        ["verified_by"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_check_constraint(
        "ck_traders_verification_status",
        "traders",
        _in_list("verification_status", VERIFICATION_STATUSES),
    )
    # Backfill: existing verified traders are approved, everyone else is pending.
    op.execute("UPDATE traders SET verification_status = 'approved' WHERE verified IS TRUE")
    op.create_index("ix_traders_verification_status", "traders", ["verification_status"])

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
        INSERT INTO platform_settings (key, value, value_type, category, description, is_public) VALUES
            ('platform.display_name', '"Spicikles"'::jsonb, 'string', 'general',
             'Platform name. Shown in the site footer and returned by GET /public/settings.', TRUE),
            ('platform.support_email', '"hello@spicikles.com"'::jsonb, 'string', 'general',
             'Support address. Shown in the site footer and returned by GET /public/settings.', TRUE),
            ('marketplace.bid_max_active_days', '30'::jsonb, 'integer', 'marketplace',
             'Maximum number of days a trader bid may remain active. Enforced when a listing is created. Range 1-365.', FALSE),
            ('verification.auto_approve', 'false'::jsonb, 'boolean', 'verification',
             'When enabled, newly registered traders are approved on creation. Enforced during registration. Intended for testing only.', FALSE),
            ('security.session_idle_timeout_minutes', '30'::jsonb, 'integer', 'security',
             'Lifetime of newly issued access tokens, in minutes. Enforced at sign-in, two-factor sign-in and refresh. Range 5-1440.', FALSE)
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
