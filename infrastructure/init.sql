CREATE EXTENSION IF NOT EXISTS postgis;

-- TOKEN_SYSTEM_REMOVED — tier, tokens_remaining, token_version columns removed
CREATE TABLE users (
    id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    email             TEXT NOT NULL UNIQUE,
    name              TEXT,
    password_hash     TEXT NOT NULL,
    role              TEXT NOT NULL CHECK (role IN ('farmer', 'trader', 'admin')),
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
    business_type   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_traders_location ON traders USING GIST (location);
CREATE INDEX idx_traders_verified ON traders (verified);
CREATE INDEX idx_traders_business_type ON traders (business_type);

CREATE TABLE live_rates (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    commodity       TEXT NOT NULL CHECK (commodity IN ('cardamom','black_pepper','nutmeg','turmeric')),
    price_per_kg    NUMERIC(10,2) NOT NULL,
    max_price_per_kg NUMERIC(12,2),
    unit            TEXT NOT NULL DEFAULT 'kg',
    source          TEXT NOT NULL,
    is_indicative   BOOLEAN NOT NULL DEFAULT FALSE,
    scraped_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_live_rates_commodity ON live_rates (commodity);
CREATE INDEX idx_live_rates_scraped_at ON live_rates (scraped_at DESC);

CREATE TABLE historical_rates (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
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

-- TOKEN_SYSTEM_REMOVED — user_usage_logs table removed

CREATE TABLE scrape_error_logs (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    source_name     TEXT NOT NULL,
    error_type      TEXT NOT NULL,
    raw_message     TEXT,
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_scrape_error_logs_occurred ON scrape_error_logs (occurred_at DESC);

-- TOKEN_SYSTEM_REMOVED — subscription_events table removed

CREATE TABLE messages (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    sender_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expression_id   UUID NOT NULL REFERENCES bid_expressions(id) ON DELETE CASCADE,
    content         TEXT NOT NULL,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_messages_expression_id ON messages (expression_id);
CREATE INDEX idx_messages_receiver_unread ON messages (receiver_id, is_read);

CREATE TABLE notifications (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type            TEXT NOT NULL,
    title           TEXT NOT NULL,
    body            TEXT NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_notifications_user_unread ON notifications (user_id, is_read);

CREATE TABLE notification_preferences (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE PRIMARY KEY,
    push_enabled        BOOLEAN NOT NULL DEFAULT TRUE,
    email_enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    sound_enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    quiet_hours_start   TIME,
    quiet_hours_end     TIME,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE farmer_locations (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id         UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    latitude        NUMERIC(10, 7) NOT NULL,
    longitude       NUMERIC(10, 7) NOT NULL,
    village         TEXT,
    district        TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_farmer_locations_coords ON farmer_locations (latitude, longitude);
CREATE INDEX idx_farmer_locations_user ON farmer_locations (user_id);

-- TOKEN_SYSTEM_REMOVED — tier and tokens_remaining removed from seed
INSERT INTO users (email, password_hash, role)
VALUES ('admin@spicyin.com', '$2b$12$LJ3m4ys3Lk0TSwHnbfOMiOXPm1Qlq5JFt00VYJ2qGQxq1xKz0gxOe', 'admin')
ON CONFLICT (email) DO NOTHING;
