CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE users (
    id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    email             TEXT NOT NULL UNIQUE,
    name              TEXT,
    password_hash     TEXT NOT NULL,
    role              TEXT NOT NULL CHECK (role IN ('farmer', 'trader', 'admin')),
    tier              TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'premium')),
    tokens_remaining  INTEGER NOT NULL DEFAULT 2,
    token_version     INTEGER NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_email ON users (email);
CREATE INDEX idx_users_role ON users (role);

CREATE TABLE traders (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id         UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    store_name      TEXT NOT NULL,
    verified        BOOLEAN NOT NULL DEFAULT FALSE,
    location        GEOGRAPHY(Point, 4326),
    zone            TEXT,
    address         TEXT,
    contact_phone   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_traders_location ON traders USING GIST (location);
CREATE INDEX idx_traders_verified ON traders (verified);

CREATE TABLE live_rates (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    commodity       TEXT NOT NULL CHECK (commodity IN ('cardamom','black_pepper','nutmeg','turmeric')),
    price_per_kg    NUMERIC(10,2) NOT NULL,
    unit            TEXT NOT NULL DEFAULT 'kg',
    source          TEXT NOT NULL,
    is_indicative   BOOLEAN NOT NULL DEFAULT FALSE,
    scraped_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_live_rates_commodity ON live_rates (commodity);
CREATE INDEX idx_live_rates_scraped_at ON live_rates (scraped_at DESC);

CREATE TABLE historical_rates (
    id              UUID DEFAULT gen_random_uuid() NOT NULL,
    commodity       TEXT NOT NULL CHECK (commodity IN ('cardamom','black_pepper','nutmeg','turmeric')),
    price_per_kg    NUMERIC(10,2) NOT NULL,
    date            DATE NOT NULL
);
CREATE UNIQUE INDEX idx_historical_rates_commodity_date ON historical_rates (commodity, date);

CREATE TABLE trader_bids (
    id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    trader_id        UUID NOT NULL REFERENCES traders(id) ON DELETE CASCADE,
    commodity        TEXT NOT NULL CHECK (commodity IN ('cardamom','black_pepper','nutmeg','turmeric')),
    bid_price_per_kg NUMERIC(10,2) NOT NULL,
    active_until     TIMESTAMPTZ NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_trader_bids_trader_commodity ON trader_bids (trader_id, commodity);
CREATE INDEX idx_trader_bids_active ON trader_bids (active_until);

CREATE TABLE bid_expressions (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    farmer_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trader_bid_id   UUID NOT NULL REFERENCES trader_bids(id) ON DELETE CASCADE,
    yield_qty_kg    NUMERIC(10,2) NOT NULL,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'contacted', 'transacted', 'declined')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_bid_expressions_trader_bid_status ON bid_expressions (trader_bid_id, status);
CREATE INDEX idx_bid_expressions_farmer ON bid_expressions (farmer_id);

CREATE TABLE transaction_logs (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    farmer_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    commodity       TEXT NOT NULL CHECK (commodity IN ('cardamom','black_pepper','nutmeg','turmeric')),
    qty_kg          NUMERIC(10,2) NOT NULL,
    price_per_kg    NUMERIC(10,2) NOT NULL,
    total_revenue   NUMERIC(12,2) GENERATED ALWAYS AS (qty_kg * price_per_kg) STORED,
    trader_name     TEXT,
    sale_date       DATE NOT NULL,
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_transaction_logs_farmer_date ON transaction_logs (farmer_id, sale_date DESC);

CREATE TABLE user_usage_logs (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feature_key     TEXT NOT NULL,
    tokens_deducted INTEGER NOT NULL DEFAULT 1,
    performed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_user_usage_logs_user_performed ON user_usage_logs (user_id, performed_at DESC);

CREATE TABLE scrape_error_logs (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    source_name     TEXT NOT NULL,
    error_type      TEXT NOT NULL,
    raw_message     TEXT,
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_scrape_error_logs_occurred ON scrape_error_logs (occurred_at DESC);

CREATE TABLE subscription_events (
    id                       UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id                  UUID REFERENCES users(id) ON DELETE SET NULL,
    razorpay_subscription_id TEXT NOT NULL,
    event_type               TEXT NOT NULL,
    amount_paise             INTEGER,
    recorded_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_subscription_events_razorpay ON subscription_events (razorpay_subscription_id);

INSERT INTO users (email, password_hash, role, tier, tokens_remaining)
VALUES ('admin@ispice.in', '$2b$12$LJ3m4ys3Lk0TSwHnbfOMiOXPm1Qlq5JFt00VYJ2qGQxq1xKz0gxOe', 'admin', 'premium', 9999)
ON CONFLICT (email) DO NOTHING;
