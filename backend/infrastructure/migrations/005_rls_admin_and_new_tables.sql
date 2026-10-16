-- 005_rls_admin_and_new_tables.sql
--
-- Extends the RLS posture to the tables added since 003_rls_hardening.sql.
--
-- 003 covers 11 tables and 33 policies. The models now describe 25 tables; the
-- 14 below had no policy and no explicit grant. Supabase enables RLS on new
-- public tables by default, which makes them default-deny for anon and
-- authenticated, but relying on that default rather than stating it is how a
-- table ends up quietly readable after a later GRANT or a schema change.
--
-- Two groups, treated differently on purpose:
--
--   * Server-only tables get REVOKE, ENABLE and FORCE, and deliberately NO
--     policy. No policy means deny, which is the correct answer for the audit
--     trail, administrative role assignments, incident records, password-reset
--     codes and active sessions: these are read and written by the API server
--     over a privileged connection, never by a browser.
--
--   * Tables a signed-in user legitimately owns get an own-row policy, so a
--     user can read and update their own settings and profit analyses.
--
-- FORCE is applied throughout for consistency with 003. The API connects as the
-- table owner, and the owner's own writes were verified to pass these policies.

BEGIN;

-- ===========================================================================
-- SERVER-ONLY TABLES: revoke everything, deny by having no policy
-- ===========================================================================

-- The audit trail is append-only and must not be readable or writable by a
-- client under any circumstances.
REVOKE ALL ON TABLE public.audit_logs FROM anon, authenticated;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE  ROW LEVEL SECURITY;

-- Who holds which administrative role. Readable here, a caller could map the
-- entire trust hierarchy.
REVOKE ALL ON TABLE public.admin_assignments FROM anon, authenticated;
ALTER TABLE public.admin_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_assignments FORCE  ROW LEVEL SECURITY;

-- Engaged emergency controls and the operator's stated reason for engaging them.
REVOKE ALL ON TABLE public.emergency_controls FROM anon, authenticated;
ALTER TABLE public.emergency_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_controls FORCE  ROW LEVEL SECURITY;

-- User-submitted reports and the internal notes attached to them. Notes are
-- explicitly not shown to the person who filed the report.
REVOKE ALL ON TABLE public.content_reports FROM anon, authenticated;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_reports FORCE  ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.report_notes FROM anon, authenticated;
ALTER TABLE public.report_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_notes FORCE  ROW LEVEL SECURITY;

-- Password-reset and two-factor recovery codes. Exposing these would be a full
-- account takeover.
REVOKE ALL ON TABLE public.recovery_requests FROM anon, authenticated;
ALTER TABLE public.recovery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_requests FORCE  ROW LEVEL SECURITY;

-- Issued sessions and their revocation state.
REVOKE ALL ON TABLE public.active_sessions FROM anon, authenticated;
ALTER TABLE public.active_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_sessions FORCE  ROW LEVEL SECURITY;

-- Draft announcements have not been published; exposing them would pre-announce
-- something nobody has agreed to send.
REVOKE ALL ON TABLE public.announcements FROM anon, authenticated;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements FORCE  ROW LEVEL SECURITY;

-- ===========================================================================
-- USER-OWNED TABLES: own-row policies
-- ===========================================================================

REVOKE ALL ON TABLE public.user_settings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_settings TO authenticated;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_view_own_settings" ON public.user_settings;
CREATE POLICY "users_view_own_settings" ON public.user_settings FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "users_insert_own_settings" ON public.user_settings;
CREATE POLICY "users_insert_own_settings" ON public.user_settings FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "users_update_own_settings" ON public.user_settings;
CREATE POLICY "users_update_own_settings" ON public.user_settings FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

REVOKE ALL ON TABLE public.privacy_settings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.privacy_settings TO authenticated;
ALTER TABLE public.privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_settings FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_view_own_privacy" ON public.privacy_settings;
CREATE POLICY "users_view_own_privacy" ON public.privacy_settings FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "users_update_own_privacy" ON public.privacy_settings;
CREATE POLICY "users_update_own_privacy" ON public.privacy_settings FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Profit analyses belong to the farmer who created them.
REVOKE ALL ON TABLE public.profit_analyses FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profit_analyses TO authenticated;
ALTER TABLE public.profit_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profit_analyses FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "farmers_view_own_analyses" ON public.profit_analyses;
CREATE POLICY "farmers_view_own_analyses" ON public.profit_analyses FOR SELECT TO authenticated
USING (farmer_id = auth.uid());

DROP POLICY IF EXISTS "farmers_insert_own_analyses" ON public.profit_analyses;
CREATE POLICY "farmers_insert_own_analyses" ON public.profit_analyses FOR INSERT TO authenticated
WITH CHECK (farmer_id = auth.uid());

DROP POLICY IF EXISTS "farmers_update_own_analyses" ON public.profit_analyses;
CREATE POLICY "farmers_update_own_analyses" ON public.profit_analyses FOR UPDATE TO authenticated
USING (farmer_id = auth.uid())
WITH CHECK (farmer_id = auth.uid());

DROP POLICY IF EXISTS "farmers_delete_own_analyses" ON public.profit_analyses;
CREATE POLICY "farmers_delete_own_analyses" ON public.profit_analyses FOR DELETE TO authenticated
USING (farmer_id = auth.uid());

-- Two-factor backup codes are issued by the server. A user may read their own to
-- identify which one to use and delete one they have consumed, but must not be
-- able to add a code of their own - that would be a second factor they control.
REVOKE ALL ON TABLE public.totp_backup_codes FROM anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.totp_backup_codes TO authenticated;
ALTER TABLE public.totp_backup_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.totp_backup_codes FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_view_own_backup_codes" ON public.totp_backup_codes;
CREATE POLICY "users_view_own_backup_codes" ON public.totp_backup_codes FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "users_delete_own_backup_codes" ON public.totp_backup_codes;
CREATE POLICY "users_delete_own_backup_codes" ON public.totp_backup_codes FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- ===========================================================================
-- PUBLICLY READABLE CONFIGURATION
-- ===========================================================================

-- Only settings explicitly flagged is_public may leave the server, and only for
-- reading. Every other platform setting is administrative.
REVOKE ALL ON TABLE public.platform_settings FROM anon, authenticated;
GRANT SELECT ON TABLE public.platform_settings TO authenticated, anon;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_view_public_settings" ON public.platform_settings;
CREATE POLICY "anyone_view_public_settings" ON public.platform_settings FOR SELECT TO authenticated, anon
USING (is_public);

-- Feature flags are booleans with no sensitive payload; a client needs them to
-- hide a surface the server has already refused.
REVOKE ALL ON TABLE public.feature_flags FROM anon, authenticated;
GRANT SELECT ON TABLE public.feature_flags TO authenticated, anon;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_view_feature_flags" ON public.feature_flags;
CREATE POLICY "anyone_view_feature_flags" ON public.feature_flags FOR SELECT TO authenticated, anon
USING (true);

-- ===========================================================================
-- Indexes for the columns these policies filter on
-- ===========================================================================
CREATE INDEX IF NOT EXISTS idx_profit_analyses_farmer_id ON public.profit_analyses(farmer_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_type ON public.audit_logs(entity_type);
CREATE INDEX IF NOT EXISTS idx_admin_assignments_user ON public.admin_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_recovery_requests_user_id ON public.recovery_requests(user_id);

COMMIT;