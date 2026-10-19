-- 007_help_desk_rls.sql
--
-- Extends the RLS posture to the support-desk tables added in 005
-- (help_tickets / help_replies), following the same two rules as
-- 005_rls_admin_and_new_tables.sql.
--
-- Both are server-only tables: the widget talks to the FastAPI surface, never
-- to the database directly, and thread content reaches a user only after the
-- API has verified a 2FA proof for it. No policy means deny, which is correct
-- for anonymous tables holding support conversations. The API connects as the
-- table owner; FORCE is applied for consistency with 003 and 005.

BEGIN;

REVOKE ALL ON TABLE public.help_tickets FROM anon, authenticated;
ALTER TABLE public.help_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_tickets FORCE  ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.help_replies FROM anon, authenticated;
ALTER TABLE public.help_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_replies FORCE  ROW LEVEL SECURITY;

COMMIT;
