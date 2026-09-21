-- 003_rls_hardening.sql
-- Production-grade RLS Security Hardening for Spicikles

-- 1. Helper Function
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT role FROM public.users WHERE id = (SELECT auth.uid());
$$;

-- 2. ENABLE AND FORCE RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users FORCE ROW LEVEL SECURITY;

ALTER TABLE public.traders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.traders FORCE ROW LEVEL SECURITY;

ALTER TABLE public.live_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_rates FORCE ROW LEVEL SECURITY;

ALTER TABLE public.historical_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_rates FORCE ROW LEVEL SECURITY;

ALTER TABLE public.trader_bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trader_bids FORCE ROW LEVEL SECURITY;

ALTER TABLE public.bid_expressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bid_expressions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.transaction_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.scrape_error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrape_error_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences FORCE ROW LEVEL SECURITY;

-- 3. REVOKE ALL FROM UNTRUSTED ROLES
REVOKE ALL ON TABLE public.users FROM anon, authenticated;
REVOKE ALL ON TABLE public.traders FROM anon, authenticated;
REVOKE ALL ON TABLE public.live_rates FROM anon, authenticated;
REVOKE ALL ON TABLE public.historical_rates FROM anon, authenticated;
REVOKE ALL ON TABLE public.trader_bids FROM anon, authenticated;
REVOKE ALL ON TABLE public.bid_expressions FROM anon, authenticated;
REVOKE ALL ON TABLE public.transaction_logs FROM anon, authenticated;
REVOKE ALL ON TABLE public.scrape_error_logs FROM anon, authenticated;
REVOKE ALL ON TABLE public.messages FROM anon, authenticated;
REVOKE ALL ON TABLE public.notifications FROM anon, authenticated;
REVOKE ALL ON TABLE public.notification_preferences FROM anon, authenticated;

-- 4. GRANT EXACT OPERATIONS TO AUTHENTICATED
GRANT SELECT, UPDATE ON TABLE public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.traders TO authenticated;
GRANT SELECT ON TABLE public.live_rates TO authenticated, anon;
GRANT SELECT ON TABLE public.historical_rates TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.trader_bids TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bid_expressions TO authenticated;
GRANT SELECT ON TABLE public.transaction_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.messages TO authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_preferences TO authenticated;

-- 5. RLS POLICIES

-- ==========================================
-- USERS
-- ==========================================
-- Users can view their own profile
CREATE POLICY "users_view_own" ON public.users FOR SELECT TO authenticated
USING (id = auth.uid());

-- Traders can view farmers who bid on their listings
CREATE POLICY "traders_view_bidding_farmers" ON public.users FOR SELECT TO authenticated
USING (
  id IN (
    SELECT be.farmer_id 
    FROM public.bid_expressions be
    JOIN public.trader_bids tb ON tb.id = be.trader_bid_id
    JOIN public.traders t ON t.id = tb.trader_id
    WHERE t.user_id = auth.uid()
  )
);

-- Users can view traders (if the user is a trader, they need to see their own user row, handled above)
-- Sometimes we need to see a trader's user name.
CREATE POLICY "users_view_traders" ON public.users FOR SELECT TO authenticated
USING (
  role = 'trader'
);

-- Users can update their own row (cannot change role securely, so we restrict in DB if possible, but FastAPI handles this)
CREATE POLICY "users_update_own" ON public.users FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- ==========================================
-- TRADERS
-- ==========================================
CREATE POLICY "anyone_view_verified_traders" ON public.traders FOR SELECT TO authenticated
USING (verified = true);

CREATE POLICY "traders_view_own" ON public.traders FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "traders_insert_own" ON public.traders FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "traders_update_own" ON public.traders FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "traders_delete_own" ON public.traders FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- ==========================================
-- LIVE RATES & HISTORICAL RATES
-- ==========================================
CREATE POLICY "anyone_view_live_rates" ON public.live_rates FOR SELECT TO authenticated, anon
USING (true);

CREATE POLICY "anyone_view_historical_rates" ON public.historical_rates FOR SELECT TO authenticated, anon
USING (true);

-- ==========================================
-- TRADER BIDS
-- ==========================================
CREATE POLICY "anyone_view_active_bids" ON public.trader_bids FOR SELECT TO authenticated
USING (active_until IS NULL OR active_until > now());

CREATE POLICY "traders_view_own_bids" ON public.trader_bids FOR SELECT TO authenticated
USING (trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid()));

CREATE POLICY "traders_insert_own_bids" ON public.trader_bids FOR INSERT TO authenticated
WITH CHECK (trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid()));

CREATE POLICY "traders_update_own_bids" ON public.trader_bids FOR UPDATE TO authenticated
USING (trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid()))
WITH CHECK (trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid()));

CREATE POLICY "traders_delete_own_bids" ON public.trader_bids FOR DELETE TO authenticated
USING (trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid()));

-- ==========================================
-- BID EXPRESSIONS
-- ==========================================
CREATE POLICY "farmers_view_own_expressions" ON public.bid_expressions FOR SELECT TO authenticated
USING (farmer_id = auth.uid());

CREATE POLICY "traders_view_expressions_on_their_bids" ON public.bid_expressions FOR SELECT TO authenticated
USING (trader_bid_id IN (SELECT id FROM public.trader_bids WHERE trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid())));

CREATE POLICY "farmers_insert_expressions" ON public.bid_expressions FOR INSERT TO authenticated
WITH CHECK (farmer_id = auth.uid());

CREATE POLICY "farmers_delete_own_expressions" ON public.bid_expressions FOR DELETE TO authenticated
USING (farmer_id = auth.uid());

CREATE POLICY "traders_update_expression_status" ON public.bid_expressions FOR UPDATE TO authenticated
USING (trader_bid_id IN (SELECT id FROM public.trader_bids WHERE trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid())))
WITH CHECK (trader_bid_id IN (SELECT id FROM public.trader_bids WHERE trader_id IN (SELECT id FROM public.traders WHERE user_id = auth.uid())));

-- ==========================================
-- TRANSACTION LOGS
-- ==========================================
CREATE POLICY "farmers_view_own_transactions" ON public.transaction_logs FOR SELECT TO authenticated
USING (farmer_id = auth.uid());

-- ==========================================
-- MESSAGES
-- ==========================================
CREATE POLICY "participants_view_messages" ON public.messages FOR SELECT TO authenticated
USING (sender_id = auth.uid() OR receiver_id = auth.uid());

CREATE POLICY "sender_insert_messages" ON public.messages FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid());

CREATE POLICY "receiver_update_messages_read" ON public.messages FOR UPDATE TO authenticated
USING (receiver_id = auth.uid())
WITH CHECK (receiver_id = auth.uid());

CREATE POLICY "sender_update_messages" ON public.messages FOR UPDATE TO authenticated
USING (sender_id = auth.uid())
WITH CHECK (sender_id = auth.uid());

CREATE POLICY "sender_delete_messages" ON public.messages FOR DELETE TO authenticated
USING (sender_id = auth.uid());

-- ==========================================
-- NOTIFICATIONS
-- ==========================================
CREATE POLICY "users_view_own_notifications" ON public.notifications FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "users_update_own_notifications" ON public.notifications FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "users_delete_own_notifications" ON public.notifications FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- ==========================================
-- NOTIFICATION PREFERENCES
-- ==========================================
CREATE POLICY "users_view_own_preferences" ON public.notification_preferences FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "users_insert_own_preferences" ON public.notification_preferences FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "users_update_own_preferences" ON public.notification_preferences FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- ==========================================
-- SCRAPE ERROR LOGS
-- ==========================================
-- No policies needed. Only server/admin can access.

-- ==========================================
-- PERFORMANCE INDEXES
-- ==========================================
CREATE INDEX IF NOT EXISTS idx_users_id ON public.users(id);
CREATE INDEX IF NOT EXISTS idx_traders_user_id ON public.traders(user_id);
CREATE INDEX IF NOT EXISTS idx_trader_bids_trader_id ON public.trader_bids(trader_id);
CREATE INDEX IF NOT EXISTS idx_bid_expressions_farmer_id ON public.bid_expressions(farmer_id);
CREATE INDEX IF NOT EXISTS idx_bid_expressions_trader_bid_id ON public.bid_expressions(trader_bid_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_id ON public.messages(receiver_id);
