-- 006_seed_admin_configuration.sql
--
-- Seeds the administrative configuration tables.
--
-- These rows normally arrive with alembic revision 003. The database was rebuilt
-- from the SQLAlchemy models, which describe the *structure* of these tables but
-- not their initial contents, so the rows have to be inserted explicitly.
--
-- Every statement is ON CONFLICT DO NOTHING, so re-running is harmless and an
-- administrator's later edits are never overwritten.
--
-- Only flags and settings that the application actually reads are seeded. A
-- switch nothing consults would present an operator with a control that changes
-- nothing.

INSERT INTO feature_flags (key, enabled, name, description, category) VALUES
    ('trader_discovery_map', TRUE, 'Trader discovery map',
     'Lets farmers find verified traders. When off, the discovery endpoint refuses with FEATURE_DISABLED.', 'marketplace'),
    ('farmer_profit_analyser', TRUE, 'Profit analyser',
     'Farmer-facing profit analysis tool. When off, the profit endpoints refuse with FEATURE_DISABLED, so the tool and its history are both out of reach.', 'farmer_tools')
ON CONFLICT (key) DO NOTHING;

-- `version` is the optimistic-concurrency counter written by the settings API. It
-- is NOT NULL with no server default, so a seed must state it explicitly.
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

INSERT INTO emergency_controls (key, active) VALUES
    ('maintenance_mode', FALSE),
    ('new_listings_paused', FALSE),
    ('bidding_paused', FALSE)
ON CONFLICT (key) DO NOTHING;