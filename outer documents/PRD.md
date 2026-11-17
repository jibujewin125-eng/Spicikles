# Spicikles — Product Requirements Document

**Version:** 1.2.0
**Date:** 2026-11-16
**Status:** Active Development — Production Hardening Complete
**Domain:** i-spice / spicikles.com

> **Trade · Grow · Prosper** — Kerala Spices

---

## 1. Executive Summary

Spicikles is a full-stack digital marketplace and analytics platform purpose-built for Kerala's spice trading ecosystem. It connects spice farmers, verified traders, and platform administrators through real-time commodity pricing, geospatial trader discovery, a profit analysis engine, and an end-to-end bidding and messaging workflow.

The platform scrapes live prices for **cardamom, black pepper, nutmeg, and turmeric** from official sources (Spices Board India, IPSTA/CML, KisanDeals), provides AI-powered commodity insights via OpenRouter, and offers a deterministic profit analysis engine that evaluates yield, costs, revenue, and margin — all server-side, never trusted from the client.

All features are currently **free** (payment gateway removed on 2026-07-24). The system is production-ready with JWT authentication (access + refresh tokens), role-based access control (farmer / trader / admin), TOTP-based two-factor authentication, real-time WebSocket chat via Socket.IO, PostGIS-powered geographic queries, and comprehensive error handling.

---

## 2. Problem Statement

Kerala's spice trade — a multi-billion-rupee industry — remains fragmented across phone calls, informal middlemen, and paper ledgers. Farmers lack transparent, real-time market pricing and struggle to reach verified buyers. Traders have no centralized way to discover nearby suppliers, post competitive bids, or manage deal flow at scale. The result: information asymmetry, unfair pricing, missed deals, and zero traceability.

**Core problems Spicikles solves:**

| Problem | Impact | Spicikles Solution |
|---|---|---|
| No centralized, live commodity pricing | Farmers sell below market rate | Scraped live rates from Spices Board, IPSTA/CML, updated every 12 hours |
| Middleman opacity | Farmers receive 40-60% of final price | Direct farmer-trader bidding with transparent pricing |
| No geographic discovery | Traders rely on word-of-mouth | PostGIS-powered Trader Map with radius-based search |
| No profit visibility | Farmers can't evaluate deals | Deterministic Profit Analyser with yield, cost, and margin analysis |
| Informal deal tracking | No audit trail | Transaction log, calendar, and analytics dashboard |
| No real-time communication | Delayed negotiations | Socket.IO chat tied to bid expressions |

---

## 3. Target Users

### 3.1 Spice Farmers (Primary)
- Small to mid-scale spice cultivators in Kerala (cardamom, pepper, nutmeg, turmeric)
- Need: real-time market rates, profit analysis, trader discovery, deal tracking
- Access: free, full platform features

### 3.2 Spice Traders / Buyers
- Registered spice merchants, procurement agents, cooperatives
- Need: nearby farmer discovery, bid management, deal pipeline, verification badge
- Access: free, verified by admin before bidding is enabled

### 3.3 Platform Administrators
- Spicikles operations team
- Need: trader verification, user management, system health, scraper monitoring
- Access: full admin dashboard

---

## 4. Core Features

### 4.1 Live Commodity Rates

**Endpoint:** `GET /rates/live`, `GET /rates/history`

Real-time pricing for four core Kerala spices, scraped automatically twice daily (06:00 and 18:00 IST) via APScheduler:

| Commodity | Source | Scraper |
|---|---|---|
| Cardamom (Small) | Spices Board India | `spices_board_scraper.py` |
| Cardamom (Large) | Spices Board India | `spices_board_scraper.py` |
| Black Pepper | CML / Commodity Market Live | `ipsta.py` |
| Turmeric | CML / Commodity Market Live | `turmeric_scraper.py` |
| Nutmeg | KisanDeals | `nutmeg_scraper.py` |

**Key behaviors:**
- All scrapers run in parallel with retry logic (`scrape_with_retry`)
- Circuit breaker pattern (5 failures → open, 300s reset → half-open → test → closed)
- Exponential backoff on retries (2s → 4s → 8s → 16s → 32s, max 5 attempts)
- Per-scraper health tracking (total runs, successes, failures, consecutive failures, circuit state)
- Stale data detection (24h threshold)
- Health endpoint: `GET /admin/scraper-health`
- On failure, the system falls back to `is_indicative = true` (last known rate)
- Redis cache is cleared after each scrape run to serve fresh data
- Scrape errors are logged to `scrape_error_logs` table with 90-day retention
- Historical rates stored for 30-day trend analysis
- Admin alert emails sent on scrape failure (via SendGrid)

### 4.2 Profit Analyser

**Endpoint:** `POST /profit/analyze`, `GET /profit/history`

A deterministic, server-side analysis engine (no LLM, no DB, no network — pure functions) that evaluates a farmer's spice batch across two independent axes:

**Yield Axis:**
- Compares actual yield % against farmer-provided expected min/max benchmarks
- Classifies as: JACKPOT / EXCELLENT / GOOD / AVERAGE / BAD / WORST_DEAL / INVALID

**Financial Axis:**
- Evaluates profit margin against break-even price
- Thresholds: exceptional (35%+), strong (20%+), healthy (10%+)
- Classifies as: JACKPOT / EXCELLENT / GOOD / AVERAGE / BAD / WORST_DEAL

**Overall Assessment:**
- Combines both axes using a matrix of yield + financial classifications
- Generates: headline, yield line, finance line, watch line, opportunity line

**Advanced Features:**
- 6 cost categories: labour, drying, energy, transport, packaging, other
- 6 scenario models (current, ±10% yield, ±10% price, +10% processing cost)
- Opportunity lever detection (yield vs. price vs. cost reduction)
- All results saved to `profit_analyses` table for history
- Frontend mirror at `frontend/lib/profitAnalysis.ts` (must stay in sync)

### 4.3 Trader Map (Geospatial Discovery)

**Endpoints:** `GET /traders/nearby`, `GET /traders/map/farmers`, `GET /geo/search`

- PostGIS-powered geographic queries using `ST_DWithin`, `ST_Distance`
- Trader location stored as `Geography(POINT, 4326)` column
- Radius-based search (default 20 km; the trader map and farmer dashboard share `NEARBY_TRADER_RADIUS_KM`) with commodity filter
- Leaflet + React-Leaflet frontend with Supercluster clustering
- Nominatim/OpenStreetMap geocoding via `/geo/search`
- Map view for farmers to discover verified traders who set a location — a live bid enriches the sheet when present, but is not a visibility requirement (task 63)
- Map view for traders to discover nearby farmers (admin API)

### 4.4 Marketplace

**Endpoints:** `GET /marketplace/listings`, `GET /marketplace/product/{id}`

- Public listing of all active trader bids with commodity, price, store name, verification status, zone
- Product detail page with seller info, market rate comparison, commodity descriptions
- Commodity-specific metadata: description, moisture content, quality grade, delivery terms
- Image upload support for bid photos (JPEG, PNG, WebP, GIF; max 5 MB)
- Filter by commodity type

### 4.5 Bidding & Expression of Interest

**Endpoints:** `POST /traders/bids`, `POST /traders/bids/express`, `PATCH /traders/expressions/{id}`

**Trader workflow:**
1. Create a bid with commodity, price per kg, active-until date
2. Upload product photo (stored in the `listings` bucket — Supabase Storage when it is configured, the instance disk at `/uploads/listings/` otherwise)
3. Receive expressions of interest from farmers
4. Update expression status: contacted → accepted / declined / transacted

**Farmer workflow:**
1. Browse active bids on marketplace or trader map
2. Express interest with yield quantity (kg)
3. Receive notifications on status changes

**Business rules:**
- Trader must be verified by admin before creating bids
- Duplicate expressions from same farmer on same bid are rejected (HTTP 409)
- Expired bids cannot receive new expressions
- All status changes trigger push notifications to the other party
- **Bid identity (F-32):** a bid has an internal UUID `id` (server only) and a 16-char `public_id`. Only `public_id` may appear in a URL, in a browser-facing response or on a rendered page. Bid endpoints accept either form (`app/services/bid_identity.py`), but a response that omits `public_id` leaves the client with no usable identifier — every request it then builds from that is a 404 (`/bids/undefined`). `GET /traders/bids/incoming` therefore also returns `bid_public_id`, so expressions join to listings on the same key
- **Conversation entry points:** a trader reaches a conversation from the bid row (Message / Reply) or from the portal's Farmer Expressions table; a farmer reaches it from the marketplace bid. A conversation exists only once a farmer has expressed interest in a trader's bid — the data model anchors it on the `BidExpression`

### 4.6 Chat (Real-Time Messaging)

**Endpoints:** `GET /chat/conversations`, `GET /chat/conversations/by-expression/{id}`, `GET /chat/conversations/by-bid/{bid_id}`, `GET /chat/conversations/{expression_id}/messages`, `POST /chat/conversations/{expression_id}/messages`

**Socket.IO events:** server → client `notification`, `chat_message`, `user_online`, `user_offline`, `user_typing`, `user_typing_stop`, `messages_read`, `bid_status_updated`; client → server `typing_start`, `typing_stop`, `mark_read`, `ping`

- Socket.IO integration for real-time message delivery, connected **same-origin through the `/api` proxy** (`path: "/api/socket.io"`, polling first) so the HttpOnly session cookie authenticates the connection
- Conversations scoped to bid expressions (farmer ↔ trader). There are **no conversation rooms** — every event is scoped to the participants' `user:{id}` rooms, which is what keeps a conversation private without a join protocol
- Cursor-based pagination for message history
- Unread message count per conversation
- Auto-read on message fetch (mark unread messages as read)
- Notifications dispatched on new messages via `NotificationService`
- Batch-loaded conversation list with last message preview and unread counts
- **Typing indicators:** Real-time typing status per conversation (1.5s timeout), delivered to the other participant only
- **Online/offline status:** Server tracks connected SIDs and broadcasts to every connected user
- **Read receipts:** Three states — `sending` (optimistic, no server ID), `sent` (server ID assigned), `read` (recipient viewed)
- **Optimistic message insertion:** Messages appear instantly in UI before server confirmation
- **Failures are visible:** a request that fails must render an error state with a retry, never the empty state. A 404, a timeout or a rejected request that is rendered as "No conversations yet" / "No messages yet" reads as "nobody has written anything" — which is how a trader with three unread messages was told the conversation was empty

### 4.7 Calendar & Transaction Log

**Endpoints:** `GET /calendar/dashboard`, `GET /calendar/entries`, `POST /calendar/entries`, `PATCH /calendar/entries/{id}`, `DELETE /calendar/entries/{id}`

- Farmer-only feature for tracking sales over time
- Dashboard with: monthly revenue, yearly revenue, best-performing spice, avg realized price vs. market price, 6-month revenue trend
- CRUD operations on individual transaction entries
- Future-date validation (cannot log future sales)
- Calendar entries feed into analytics and profit analysis

### 4.8 Analytics Dashboard

**Endpoints:** `GET /analytics/overview`, `GET /analytics/sales`, `GET /analytics/recommendations`

- Monthly revenue, transaction count, average price, best spice
- Commodity revenue breakdown with percentage share
- Market trends from live rates
- Monthly revenue time series
- Earnings sparkline and price trend data
- Sell/Hold recommendations based on live vs. indicative rates

### 4.9 Notifications

**Endpoints:** `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}/read`, `PATCH /notifications/read-all`, `DELETE /notifications/{id}`, `GET /notifications/preferences`, `PATCH /notifications/preferences`

- Cursor-based pagination with configurable limit
- Notification types: `new_message`, `farmer_interested`, `trader_contacted`, `bid_declined`, `bid_completed`
- Per-user preferences: push, email, sound, quiet hours, per-type overrides
- Metadata-rich (JSONB): bid_id, expression_id, commodity, farmer_name
- Admin cleanup endpoint with configurable retention (7-365 days)
- Stored in `notifications` table with `is_read` flag

### 4.10 Admin Panel

**Endpoints:** `GET /admin/traders`, `PATCH /admin/traders/{id}/verify`, `PATCH /admin/traders/{id}`, `GET /admin/stats`, `GET /admin/health`, plus admin sub-router endpoints (`/admin/support/*`, `/admin/reports/*`, `/admin/users/*`, …)

- Trader verification workflow (toggle `verified` flag)
- Trader management: update store name, zone, address
- Platform statistics: total users, active farmers, active traders, total trades
- System health: database connectivity, last scrape timestamp, API status
- Recent users list (last 10 signups)
- **Support inbox** — widget tickets with reply/status workflow, gated on `support.read` / `support.manage` (see 4.16)
- Sidebar navigation and `Ctrl+K` command palette entries are permission-filtered per admin

### 4.11 Authentication & Security

**Endpoints:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/login/2fa`, `POST /auth/2fa/recovery-request`, `POST /auth/2fa/recovery-verify`, `POST /settings/2fa/setup`, `POST /settings/2fa/verify`, `POST /settings/2fa/disable`, `POST /admin/send-recovery-code`

- **JWT tokens:** HS256-signed access tokens (30 min expiry) + refresh tokens (7 day expiry)
- **Password hashing:** bcrypt with auto-generated salt
- **Role-based access:** `farmer`, `trader`, `admin` — enforced via `require_role()` dependency
- **Two-Factor Authentication (TOTP):**
  - PyOTP-based TOTP secret generation
  - QR code generation via `qrcode` for authenticator apps (client-side rendering)
  - 2 backup codes (hashed, single-use) stored in `totp_backup_codes`
  - Login enforcement: password → 2FA code → tokens (temp token with 5min expiry)
  - Backup codes accepted as alternative to TOTP during login
- **2FA Recovery Flow:**
  - User requests recovery via `POST /auth/2fa/recovery-request` → email sent to admin
  - Admin reviews and sends 6-digit recovery code via `POST /admin/send-recovery-code` (24h expiry)
  - User verifies recovery code via `POST /auth/2fa/recovery-verify` → 2FA disabled, tokens issued
  - Recovery codes stored in `recovery_requests` table with `expires_at` and `used` flag
  - Rate limited: 3 recovery requests per email per hour
- **Session management:** Active sessions tracked in `active_sessions` with device info, IP, last active
- **Password/username change tracking:** `password_changed_at`, `username_changed_at` timestamps
- **JWT secret validation:** Refuses to start in production without a proper `JWT_SECRET_KEY`

### 4.12 Image Upload

**Endpoint:** `POST /upload`, `POST /traders/bids/{id}/upload`

- One storage layer for every photo (`app/services/image_storage.py`): Supabase Storage when it is configured and reachable, the instance disk otherwise
- Static file serving via FastAPI `StaticFiles` at `/uploads/` (the disk tier only)
- Supported formats: JPEG, PNG, WebP, GIF — every photo is re-encoded as an upright, bounded JPEG before it is stored
- Maximum size: 5 MB
- Organized by type: `avatars/` for profile photos, `listings/` for bid photos (each with a card-sized companion written beside it)
- A replaced photo is deleted from whichever store holds it, so the quota is not filled by orphans
- User avatar support via `avatar_url` field

### 4.13 AI Commodity Insights (Optional)

**Service:** `app/services/ai_service.py`

- Powered by OpenRouter API (model: `inclusionai/ling-3.0-flash:free`)
- Generates 3-4 sentence market analysis based on 30-day price data
- Inputs: current price, 30-day range, average, trend direction, data point count
- Disabled gracefully when `OPENROUTER_API_KEY` is not set
- Temperature 0.3 for factual, data-driven output
- 15-second timeout, non-blocking (returns `None` on failure)

### 4.14 User Settings & Privacy

**Tables:** `user_settings`, `notification_preferences`, `privacy_settings`

- **User Settings:** preferred commodities, unit (kg), payment method, delivery method, buying area, quantity range, quality grade, theme (system/light/dark), language, currency (INR)
- **Privacy Settings:** profile discoverable, approximate location visibility, contact permissions
- **Notification Preferences:** per-type overrides, quiet hours, push/email/sound toggles

### 4.15 Geocoding

**Endpoint:** `GET /geo/search`

- OpenStreetMap Nominatim integration
- Returns: display name, lat/lng, city, state, country
- Used for trader location search and store address lookup

### 4.16 Help & Support (Help Desk)

**Endpoints:** `POST /help/submit`, `POST /help/threads/unlock`, `GET /help/threads`, `GET /admin/support`, `GET /admin/support/summary`, `GET /admin/support/{id}`, `POST /admin/support/{id}/reply`, `PATCH /admin/support/{id}/status`

**The widget (farmers and traders):**

- Floating launcher on every page except `/admin/*` (bottom-right; sits above the mobile BottomNav and safe-area inset; hidden behind the admin console — operators help, they don't ask)
- Submission form: four issue chips — "I can't sign in to my account", "I lost my app data", "My 2FA / recovery code isn't working", "Problem with a listing or trade" — plus a free-text concern and an **email input only** (no username field; TOTP is the only auth factor referenced, never "passkeys")
- Submit: `POST /help/submit`, rate-limited 5/hour per IP **and** per contact email; anonymous tickets are linked to a real account when the address matches an existing user (admin-facing context only, never revealed)
- Success copy is branched but never an oracle: "You'll receive a message in [email] soon" always, with the 2FA note ("If your account has two-factor authentication, you can also read the reply right here — verify with your 6-digit authenticator code") shown **unconditionally** so submitting cannot reveal whether an address has an account or 2FA

**Reading replies in the widget:**

- Signed-in users: their threads load with the session alone (`GET /help/threads`), email prefilled — no TOTP gate
- Anonymous users: the unlock view takes the email + a live 6-digit authenticator code; `POST /help/threads/unlock` verifies TOTP against the account's secret and returns the threads (the code is verified, never consumed)
- Unknown email, account without 2FA, and wrong code all answer the same generic `SUPPORT_UNLOCK_FAILED` (401) — no enumeration oracle; the refusal burns an equal-time dummy verify. Budget: 5 attempts/5h per IP+email
- Signed-out users with 2FA always have the email fallback — a ticket is never trapped behind device loss

**The admin inbox (Support console):**

- List page with Open/Answered/Closed stat tiles, search by contact email, status filter; detail page with the message, the conversation (emails marked "stored only" vs "delivered"), reply composer and status control
- Reply: stored, flips `open` → `answered` (a non-open ticket stays `answered` never regresses), optional SendGrid copy when delivery is configured — the UI and toasts are honest about which happened
- Status flow: `open` → `answered` → `closed`, with `closed` reopenable; transitions are audited (`support.ticket_replied`, `support.ticket_status_changed`), reply bodies deliberately excluded from the audit trail
- Permissions: `support.read` gates the inbox; `support.manage` gates reply/status changes. Both ship in `ALL_PERMISSIONS`, and the dedicated `support_officer` staff role grants exactly them

**Storage:** `help_tickets` and `help_replies` (Alembic `e8f9b2c4a6d7`); both tables are server-only behind force RLS — no Supabase client can read a ticket.

### 4.17 App Review & Rating

**Endpoints:** `POST /reviews`, `GET /reviews/me`, `GET /reviews/summary` (admin, `reviews.read` permission)

**The page — "Rate the app" (`/reviews`, farmers and traders):**

- Sidebar entry for farmer/trader roles; session-guarded like settings/profile
- One overall 1–5 star rating (hover-fill with a live label: Poor → Excellent) plus an optional free-text comment (≤1000 chars, live counter)
- **One review per account, editable:** the first submission is 201 ("Submit rating"), a revisit is 200 ("Update review") — the second submission REPLACES the first; `GET /reviews/me` pre-fills the form
- Writes rate-limited 5/hour per user; a failed read never blocks the form (submit surfaces real errors); success/error states use honest copy, and the page states plainly that ratings are "visible only to the Spicikles team" — there is deliberately **no public wall of reviews**

**The admin view ("App reviews" in the console):**

- Scorecard StatTiles: average rating, total reviews, recommenders (4–5★ count + share)
- Rating distribution bars (5→1, cardamom fill scaled to the peak star count)
- The 10 most recent comments with author (name else email), role pill and relative time; error/empty states follow console primitives
- Nav item and endpoint are gated on the new `reviews.read` permission — granted to `admin`, `support_officer` and `analyst` (super_admin via `ALL_PERMISSIONS`); ordinary accounts always get 403

**Storage:** `app_reviews` (Alembic `b2c3d4e5f6a7`): `user_id` unique FK (CASCADE on account deletion), `overall_rating` CHECK 1–5, optional `comment`, timestamps; one row per user, editable in place; server-only behind force RLS like the help desk. Indexes on `created_at DESC` and `overall_rating`.

### 4.18 Trader Location — City-Level Manual Upload

Traders choose how their buying location appears on the trader map. The city-level option publishes an AREA, never a point: the trader types a city name (the browser never submits coordinates), optionally plus a ≤120-char plain-text landmark note ("4 km from Kottayam railway station").

**Endpoints:** `PATCH /traders/location/city` (trader, 5/h per trader), `DELETE /traders/location` (removes all location data — trader's choice), `GET /traders/profile` → `location` block (method/city/state/country/landmark_note/has_location/updated_at — own data, no coords echoed).

**Server-side resolution:** `geo_service.resolve_city()` queries OpenStreetMap Nominatim directly (platform UA per usage policy, 10 s timeout, private 24 h TTL cache of ~500 entries by lowercase query). The typed string is re-resolved on the server even when the client picked a structured suggestion. Garbage input → 422 `CITY_NOT_FOUND`; Nominatim unreachable → 503 `GEO_UNAVAILABLE`.

**Storage (migration `c4d5e6f7a8b9`):** `traders` gains `location_method` ('pin' | 'city'), `manual_city`/`manual_state`/`manual_country` (canonical names from the server lookup — not the raw typed string), `manual_landmark_note`, `location_updated_at`. The city centroid is rounded to 2 decimals (~1.1 km) BEFORE anything is stored, and it OVERWRITES `location` — once a trader is on the city method, no fine coordinates exist anywhere on the server. Legacy `PATCH /traders/location` pins now set `location_method='pin'` and clear the manual fields.

**Publication rules on `GET /traders/nearby`:**
- eligibility → verified trader with a stored location whose `profile_discoverable` is left on, inside the radius. An **active bid is not required** (task 63): requiring one made traders who shared a location invisible whenever they were not buying. When bids exist, `LEFT JOIN LATERAL` picks the best one (active first, then latest) → **one row per trader** (a trader with several active bids used to duplicate their marker) and `bid_active` tells the UI whether a live price exists
- city rows → the coarse centroid as-is (nothing finer exists to leak) plus `place_label` ("Kottayam, Kerala"), `landmark_note`, `approximate: true`, `location_updated_at`
- legacy pin rows → coordinates rounded to ~110 m (parity with the farmer map endpoint)
- `show_approximate_location=false` (privacy settings) → NO coordinates for that trader at all, text only — for either method
- `profile_discoverable=false` → the trader is filtered out inside SQL (presence not even inferable) and `GET /traders/:id` 404s for everyone except the owner and admins — closes a long-standing unenforced-privacy-setting gap

**UI:** `TraderMapView` gains a trader-only location bar (current place + "Set/Update location") opening `CityLocationInput` — debounced autocomplete through the existing `/geo/search` proxy, note with live 120-char counter, privacy framing ("city-level area — never your exact address; visible to signed-in users only"), Remove button. City-rendered traders draw a ~4 km halo circle and their bottom sheet shows "City, State · landmark note" with a "City area" pill; save/remove triggers an immediate map re-query. Welcome screen gains a legal footer (About Us, Privacy Policy, Terms, Contact) — additive only.

**Legal:** privacy policy §2.7 discloses exactly what is stored/seen/controlled plus the Nominatim third-party hop; trader terms §12 adds accuracy/no-someone-else's-location duties; FAQ and data-rights updated to match. Draft-quality copy pending counsel review.

---

## 5. Non-Functional Requirements

### 5.1 Performance
- Database connection pool: 10 base connections, 20 overflow
- Redis caching for live rates (cleared on scrape)
- `pool_pre_ping` enabled for connection health checks
- Statement cache disabled (`statement_cache_size=0`) for async compatibility
- Batch-loaded queries in chat and trader list endpoints (N+1 prevention)
- **Every API request has a 10 s timeout** (`AbortSignal.timeout`, combined with any caller signal), so a request that never resolves cannot leave a panel spinning forever
- **Failures are per-section, not per-page:** a panel that fails shows its own error and the rest of the page still renders. "Both sections must fail" is not a failure condition — one broken endpoint must not blank the page

### 5.2 Security
- CORS configurable via `CORS_ORIGINS` env var
- JWT secret auto-generated in debug mode, enforced in production
- bcrypt password hashing
- TOTP 2FA with backup codes
- Role-based endpoint protection
- File upload validation (type + size)
- Input validation via Pydantic schemas
- Global exception handlers with sanitized error responses
- No secrets in codebase (all via `.env`)

### 5.3 Reliability
- Circuit breaker on scrapers (5 failures → open, auto-recovery)
- Exponential backoff on scraper retries
- Scraper health monitoring with stale data detection (24h)
- Graceful degradation: AI insights optional, Redis optional
- Fallback to indicative rates on scraper failure
- Scraper error logging with 90-day retention
- Admin alert emails on critical failures
- Health check endpoint at `GET /health`
- Scraper health endpoint at `GET /admin/scraper-health`

### 5.4 Scalability
- Async I/O throughout (FastAPI + asyncpg + SQLAlchemy async)
- Socket.IO for real-time features (long-polling first through the same-origin proxy; the WebSocket upgrade does not survive the proxy)
- Cursor-based pagination (not offset-based)
- APScheduler for background job management

### 5.5 Observability
- Structured JSON logging (timestamp, level, logger, message)
- Scrape error logs with source, type, and raw message
- Per-scraper health tracking (consecutive failures, circuit state)
- Admin health dashboard (DB, API, last scrape)
- Scraper health endpoint: `GET /admin/scraper-health`
- System statistics endpoint
- CI/CD pipeline (GitHub Actions)

### 5.6 Internationalization
- `next-intl` for frontend i18n
- English only (via `messages/en.json`)
- Locale-based routing (`/[locale]/...`)

---

## 6. Tech Stack

### 6.1 Frontend
| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) — built and served by **vinext** (Vite) on a Cloudflare Worker |
| Language | TypeScript 5.4+ |
| UI | React 19, Radix UI primitives, Tailwind CSS 3.4 |
| State/Forms | React hooks, controlled components |
| Charts | Recharts 3.8 |
| Maps | Leaflet + React-Leaflet + Supercluster |
| Real-time | Socket.IO Client 4.8 (same-origin through the `/api` proxy) |
| i18n | next-intl 4.14 |
| Testing | Vitest 4.11, Testing Library, Playwright 1.62 |
| Build | `vite build` (vinext) + a backend-origin guard, deployed with `vinext-cloudflare deploy` |

### 6.2 Backend
| Layer | Technology |
|---|---|
| Framework | FastAPI 0.141 |
| ASGI | Uvicorn 0.31 |
| Database | PostgreSQL (via asyncpg 0.31) |
| ORM | SQLAlchemy 2.0 (async, with GeoAlchemy2) |
| PostGIS | GeoAlchemy2 0.15.1 |
| Auth | python-jose (JWT), bcrypt 4.2, pyotp 2.10 |
| HTTP Client | httpx 0.28 |
| Scraping | BeautifulSoup4 4.12, lxml 6.1 |
| Scheduling | APScheduler 3.10 |
| Real-time | python-socketio 5.16 |
| Email | SendGrid 6.11 |
| Config | pydantic-settings 2.6, python-dotenv 1.2 |
| QR Code | qrcode 8.0 + Pillow 12+ |
| Caching | Redis 5.2 (optional) |

### 6.3 Database

28 application tables managed via Alembic migrations (baseline: `8d0af3ac3a79`; help desk `e8f9b2c4a6d7`; app reviews `b2c3d4e5f6a7`; trader city location `c4d5e6f7a8b9`), plus Alembic's own `alembic_version` bookkeeping table. The removed-payment tables (`user_usage_logs`, `subscription_events`) were dropped — the models are gone and the tables do not exist:

| Table | Purpose |
|---|---|
| `users` | User accounts (email, role, 2FA, avatar) |
| `traders` | Trader profiles (store, location, verification) |
| `live_rates` | Current commodity prices (unique per commodity) |
| `historical_rates` | 30-day price history |
| `trader_bids` | Active bids from traders |
| `bid_expressions` | Farmer interest in bids |
| `messages` | Chat messages (sender, receiver, expression) |
| `transaction_logs` | Farmer sales records |
| `notifications` | Push/email notifications (JSONB metadata) |
| `notification_preferences` | Per-user notification config |
| `user_settings` | User preferences (commodity, theme, language) |
| `privacy_settings` | Profile visibility controls |
| `active_sessions` | Device/IP session tracking |
| `totp_backup_codes` | 2FA backup codes (hashed) |
| `profit_analyses` | Saved profit analysis batches |
| `scrape_error_logs` | Scraper failure audit trail |
| `recovery_requests` | 2FA recovery codes (email, 24h expiry) |
| `admin_assignments` | Admin console roles/assignments |
| `audit_logs` | Admin action audit trail (reply bodies excluded) |
| `platform_settings` / `feature_flags` | Console-controlled platform knobs |
| `emergency_controls` | Platform emergency kill-switch state |
| `content_reports` / `report_notes` | Abuse/dispute reports and investigation notes |
| `announcements` | Admin broadcast announcements |
| `help_tickets` | Widget support tickets (topic, message, status; server-only behind force RLS) |
| `help_replies` | Admin replies to tickets (`email_sent` delivery flag) |

### 6.4 Infrastructure
| Component | Details |
|---|---|
| Frontend hosting | Cloudflare Worker (`spicikles-frontend.jibujewin125.workers.dev`) — vinext build, deployed with `npm run deploy:vinext` |
| Backend hosting | Render web service (`https://spicikles.onrender.com`), Docker runtime, root directory `backend/`, auto-deploy on push to `main` |
| Backend port | 8000 (dev) |
| Frontend port | 6174 (dev) |
| Database | Supabase PostgreSQL (ap-south-1 pooler; `awnxuozplkeiwbcwstsc.supabase.co`), PostGIS |
| Redis | optional, for caching |
| File storage | Supabase Storage (`avatars` and `listings` buckets), falling back to the instance filesystem at `/uploads/` |
| Geocoding | OpenStreetMap Nominatim |
| AI | OpenRouter API (optional) |
| Docker | `backend/Dockerfile` only (multi-stage, non-root, healthcheck) — what Render builds. There are no compose files in the repository |
| CI/CD | GitHub Actions: lint, backend tests, frontend tests, frontend build + backend-origin guard. Deployment itself is not automated from CI |
| Migrations | Alembic async (baseline stamped; applied by the operator, or via the explicit `RUN_MIGRATIONS_ON_STARTUP` opt-in in disposable environments) |

---

## 7. Success Metrics

### 7.1 User Adoption
- Total registered users (farmers + traders)
- Monthly active users (MAU)
- Trader verification rate
- Farmer-trader connection rate (expressions per bid)

### 7.2 Platform Health
- Scraper success rate (target: >95%)
- API response time (target: <500ms p95)
- WebSocket connection stability
- System uptime (target: 99.5%)

### 7.3 Business Impact
- Total transaction volume (₹ and kg)
- Number of completed deals (status: `transacted`)
- Farmer average realized price vs. market rate
- Profit analyser usage rate

### 7.4 Code Quality
- Backend test coverage: **320 tests collected** (pytest) — they drive a live backend and require a **disposable** database (see `backend/docs/MIGRATION_RUNBOOK.md`); the suite refuses to run against a database whose name does not contain `test` unless `ALLOW_LIVE_DB_TESTS=1`
- Frontend unit tests: **152 tests across 24 files** (vitest) — including the help widget, the reviews page, the locale-strip util, the analytics loading states, the API timeout and the messaging regressions
- E2E tests: ~40 tests (Playwright) — auth, marketplace, chat, settings
- Lint: `ruff check` + `ruff format --check` (backend), `eslint --max-warnings 0` (frontend) — both clean; CI fails on any new warning
- CI/CD: GitHub Actions for lint, backend tests, frontend tests and the frontend build (with the backend-origin guard)
- Zero critical security vulnerabilities

---

## 8. Constraints & Assumptions

### 8.1 Constraints
- **Payment gateway removed** — All features are free; Razorpay integration stripped on 2026-07-24. Reinstatement requires re-adding config fields, models, and router.
- **Scraping dependency** — Live rates depend on third-party websites (Spices Board, CML, KisanDeals). Changes to their HTML structure will break scrapers.
- **Kerala-focused** — Platform is designed for Kerala's spice geography; expansion to other states requires additional scraper sources.
- **Single-commodity scope** — Currently tracks 4 spices (cardamom, black pepper, nutmeg, turmeric). Adding more requires new scrapers and model updates.
- **No mobile app** — Web-only (responsive). Native mobile apps would require separate development.
- **Redis optional** — Caching layer is graceful-degraded; not required for core functionality.
- **AI optional** — OpenRouter integration is disabled when API key is absent.

### 8.2 Assumptions
- Users have reliable internet access (at least intermittently) for price updates
- Scraped prices from official sources are accurate and timely
- Farmers can self-report yield weights and costs for profit analysis
- Trader verification is a manual admin process (not automated KYC)
- Email delivery via SendGrid is functional for alerts
- PostGIS extension is available in the PostgreSQL deployment
- All monetary values are in INR (₹)

### 8.3 Dependencies
| Dependency | Risk | Mitigation |
|---|---|---|
| Spices Board India website | High — HTML changes break scraper | Multi-strategy parsing, fallback to indicative rates |
| CML / Commodity Market Live | Medium — site availability | Retry logic, error logging, email alerts |
| KisanDeals | Medium — site availability | Retry logic, error logging |
| OpenRouter API | Low — optional feature | Graceful disable when key absent |
| SendGrid | Low — alert-only | Non-blocking, logged failures |
| Supabase PostgreSQL | Low | Standard PostgreSQL, portable |
| Nominatim (OSM) | Low — rate-limited | User-Agent header, 10s timeout |

---

## 9. API Route Map

| Prefix | Router | Tags |
|---|---|---|
| `/auth` | `auth.py` | Authentication |
| `/rates` | `rates.py` | Live & historical rates |
| `/profit` | `profit.py` | Profit analysis |
| `/traders` | `traders.py` | Trader profiles, bids, expressions, location |
| `/calendar` | `calendar.py` | Transaction calendar |
| `/admin` | `admin.py` (+ `routers/admin/`) | Admin dashboard, users, support, reports, listings, verification |
| `/contact` | `contact.py` | Contact form |
| `/help` | `help.py` | Help-desk widget tickets |
| `/reviews` | `reviews.py` | App rating |
| `/marketplace` | `marketplace.py` | Public marketplace listings |
| `/activity` | `activity.py` | User activity feed |
| `/analytics` | `analytics.py` | Analytics dashboard |
| `/users` | `users.py` | User profile management |
| `/notifications` | `notifications.py` | Push notifications |
| `/chat` | `chat.py` | Real-time messaging |
| `/geo` | `geo.py` | Geocoding |
| `/settings` | `settings.py` | User settings |
| `/upload` | `upload.py` | File uploads |
| `/admin/scraper-health` | `scraper_health.py` | Scraper health |
| `/health` | `main.py` | Health check |

Nineteen routers are mounted in `backend/app/main.py`. The payment router was
removed on 2026-07-24 (`PAYMENT_GATE_REMOVED`).

---

## 10. Appendix

### 10.1 Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://...` | PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis connection string |
| `JWT_SECRET_KEY` | *(required)* | HS256 signing key |
| `JWT_ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | Access token TTL |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Refresh token TTL |
| `OPENROUTER_API_KEY` | *(optional)* | AI insight API key |
| `SENDGRID_API_KEY` | *(optional)* | Email alert API key |
| `SUPABASE_URL` | *(optional)* | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | *(optional)* | Supabase service role key |
| `CORS_ORIGINS` | `http://localhost:3000` | Allowed origins (comma-separated) |
| `DEBUG` | `false` | Debug mode |
| `TRANSPORT_BASE_RATE_PER_KM` | `8` | Transport cost calculation |

### 10.2 Database Schema Highlights

- **UUID primary keys** on all tables (v4 random)
- **JSONB columns** for flexible metadata (notifications, advanced costs, user preferences)
- **Geography(POINT, 4326)** for trader locations with PostGIS spatial queries
- **Computed columns** on `transaction_logs.total_revenue` (`qty_kg * price_per_kg`)
- **Unique constraints** on `live_rates.commodity` and `traders.user_id`
- **Cascade deletes** on user deletion (trader profiles, bids, messages, notifications)
- **Timezone-aware timestamps** throughout (`DateTime(timezone=True)`)

### 10.3 Scraper Architecture

```
APScheduler (06:00 & 18:00 IST) + Hourly Health Check
  ├─ daily_scrape()
  │    ├─ scrape_with_retry("spices_board", SpicesBoardScraper.run)
  │    ├─ scrape_with_retry("black_pepper", IpstaScraper.run)
  │    ├─ scrape_with_retry("turmeric", TurmericScraper.run)
  │    └─ scrape_with_retry("nutmeg", NutmegScraper.run)
  │         ├─ Circuit breaker check (CLOSED → proceed, OPEN → skip with backoff)
  │         ├─ Fetch HTML via httpx
  │         ├─ Parse with BeautifulSoup/lxml
  │         ├─ Extract price(s)
  │         ├─ Upsert to live_rates table
  │         ├─ Update health tracker (success/failure)
  │         ├─ Log errors on failure
  │         └─ Send alert email on failure
  │    ├─ Clear Redis cache
  │    └─ Cleanup old error logs (90-day retention)
  └─ check_scraper_health()
       ├─ Per-scraper health status (circuit state, consecutive failures)
       ├─ Stale data detection (24h threshold)
       └─ Broadcast alerts for critical failures
```

### 10.4 Docker Architecture

There is no Docker Compose in the repository and none in production. The only
Docker artifact is `backend/Dockerfile` (multi-stage, non-root user,
healthcheck, 2 workers), which is what **Render builds** from the `backend/`
root directory.

```
Render (Docker runtime)
  └─ backend image
       ├─ FastAPI + Socket.IO ASGI app (2 workers, port 8000)
       └─ /uploads mounted as static files
```

Production concerns carried by that image:
  - Resource limits and JSON structured logging are configured on the Render
    service, not by a compose file
  - `.dockerignore` excludes dev files and the local `.env`
  - The database, the cache and the file store are external (Supabase,
    optional Redis, Supabase Storage or the disk)

### 10.5 CI/CD Pipeline

```
GitHub Actions — ci.yml (on PR/push to main)
  ├─ lint            ruff check + ruff format --check (backend, whole tree)
  │                  eslint --max-warnings 0 (frontend)
  ├─ backend-tests   pytest against a DISPOSABLE postgres (postgis/postgis:15-3.7)
  │                  + redis, with ALLOW_LIVE_DB_TESTS=1 and TEST_DATABASE_URL
  ├─ frontend-tests  vitest
  └─ frontend-build  npm run build:vinext + the backend-origin guard
                     (builds with NO .env files, so it also proves the
                      production origin is the default)
```

There is no `deploy.yml`. The backend auto-deploys when `main` is pushed; the
frontend is deployed by hand (`npm run deploy:vinext`) from a machine holding
the Cloudflare credentials.

---

*Document generated from codebase analysis. Last updated: 2026-11-16.*
