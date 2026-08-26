-- Migration 002: Database Hardening
-- Run: psql $DATABASE_URL -f 002_hardening.sql
-- Safe to run multiple times (idempotent).

-- ============================================================
-- 1. DROP farmer_locations table (privacy hardening)
--    Farmer GPS is now ephemeral — passed as request params, never stored.
-- ============================================================
DROP TABLE IF EXISTS farmer_locations CASCADE;

-- ============================================================
-- 2. Add unique constraint on live_rates.commodity
--    Ensures one row per commodity for safe UPSERT.
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_live_rates_commodity'
    ) THEN
        ALTER TABLE live_rates
            ADD CONSTRAINT uq_live_rates_commodity UNIQUE (commodity);
    END IF;
END $$;

-- ============================================================
-- 3. Add index on trader_bids(commodity, active_until)
--    Supports the most common marketplace + nearby-trader query.
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_trader_bids_commodity_active
    ON trader_bids (commodity, active_until DESC);

-- ============================================================
-- 4. Add index on bid_expressions(trader_bid_id, status)
--    Supports expression status updates and incoming-bids query.
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_bid_expressions_bid_status
    ON bid_expressions (trader_bid_id, status);

-- ============================================================
-- 5. Add index on messages(expression_id, created_at)
--    Supports message history pagination.
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_messages_expression_time
    ON messages (expression_id, created_at DESC);

-- ============================================================
-- 6. Add index on scrape_error_logs(occurred_at)
--    Supports retention cleanup queries.
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_scrape_error_logs_occurred
    ON scrape_error_logs (occurred_at);

-- ============================================================
-- Done. No data was deleted (except farmer_locations which is
-- intentionally removed per product decision).
-- ============================================================
