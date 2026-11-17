# Spicikles — Architecture

Full-stack spice trading platform connecting Kerala spice farmers with verified traders.

---

## System Overview

┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENTS                                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │  Browser SPA │  │  Mobile      │  │  Admin Panel │              │
│  │  (Next.js)   │  │  (Responsive)│  │  (/admin)    │              │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘              │
└─────────┼─────────────────┼─────────────────┼──────────────────────┘
          │ HTTPS            │                 │
          ▼                  ▼                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│         CLOUDFLARE WORKER — FRONTEND (spicikles-frontend)          │
│  vinext (Vite) build of the Next.js-compatible app                  │
│  /api/*         → rewrite to https://spicikles.onrender.com/:path*  │
│  /api/socket.io → Socket.IO through the SAME proxy (cookie auth)   │
│  /uploads/*     → rewrite to the backend's /uploads/*               │
└────────────────────────────┬────────────────────────────────────────┘
                             │ HTTPS (HTTP + Socket.IO polling)
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│             FASTAPI BACKEND (:8000 — Render)                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐              │
│  │  Auth    │ │  Rates   │ │ Marketplace│ │  Chat   │    ...15      │
│  │  Router  │ │  Router  │ │  Router   │ │  Router  │    more       │
│  └────┬─────┘ └────┬─────┘ └────┬──────┘ └────┬─────┘              │
│       │            │            │              │                    │
│  ┌────┴────────────┴────────────┴──────────────┴─────┐              │
│  │            Service Layer                           │              │
│  │  profit_analysis · ai_service · geo_service       │              │
│  │  notification_service · socket_service · totp     │              │
│  └──────────────────────┬────────────────────────────┘              │
│                         │                                           │
│  ┌──────────────────────┴────────────────────────────┐              │
│  │          SQLAlchemy 2.0 Async ORM                  │              │
│  │     asyncpg · GeoAlchemy2 · 28 models             │              │
│  └──────────────────────┬────────────────────────────┘              │
│                         │                                           │
│  ┌──────────────────────┴────────────────────────────┐              │
│  │   APScheduler (06:00 + 18:00 IST)                 │              │
│  │   4 Scrapers · retry · error logging              │              │
│  └───────────────────────────────────────────────────┘              │
│                                                                     │
│  ┌─────────────────────────┐  ┌──────────────────────┐              │
│  │   Socket.IO Server      │  │   Redis (optional)   │              │
│  │   (real-time events)    │  │   live_rates cache   │              │
│  └─────────────────────────┘  └──────────────────────┘              │
└─────────────────────────────┬────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    SUPABASE POSTGRESQL                               │
│  awnxuozplkeiwbcwstsc.supabase.co (ap-south-1 pooler)              │
│  PostgreSQL 15 + PostGIS · 28 application tables · asyncpg          │
└─────────────────────────────────────────────────────────────────────┘

---

## Frontend Architecture

### Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) — **built and served by vinext** (Vite), on a Cloudflare Worker |
| UI | React 19, Tailwind CSS 3.4, Radix UI primitives |
| Maps | Leaflet + react-leaflet + Supercluster clustering |
| Charts | Recharts |
| i18n | next-intl (locale-based routing `[locale]/`) |
| State | React Context (`AuthProvider`, `NotificationContext`) |
| Real-time | socket.io-client |
| Testing | Vitest (unit), Playwright (e2e) |

> **The runtime is vinext, not `next dev`.** `next.config.mjs` stays the
> authoritative app config, but the production artifact is produced by
> `npm run build:vinext` (a Vite build) and published as a Cloudflare Worker
> by `npm run deploy:vinext`. `output: "standalone"` is only enabled for
> Docker builds (`DOCKER_BUILD=1`) and must stay off everywhere else — when
> the plain `next build` also produced `.next/standalone`, it broke the
> Worker build's finalize step. See `frontend/DEPLOYMENT.md`.

### Route Structure

```
frontend/app/[locale]/
├── page.tsx                    # Landing / home
├── layout.tsx                  # ClientProviders + AppShell
├── (auth)/                     # Login, register
├── (farmer)/                   # Farmer dashboard
├── (trader)/                   # Trader dashboard
├── (admin)/                    # Admin panel
├── marketplace/                # Browse trader bids
├── analytics/                  # Market analytics
├── messages/                   # Chat UI
├── traders/                    # Trader directory + map
├── product/                    # Commodity detail
├── profile/                    # User profile
├── settings/                   # Account settings
├── calendar/                   # Farming calendar
├── about/                      # About page
├── contact/                    # Contact form
├── features/                   # Feature showcase
└── pricing/                    # Plans (currently free)
```

### API Proxy

The Worker proxies the backend in production:

```
/api/:path*        →  https://spicikles.onrender.com/:path*
/uploads/:path*    →  https://spicikles.onrender.com/uploads/:path*
```

**One source of truth for the origin.** The deployed backend address lives in
exactly one place — `frontend/lib/backend-origin.js`
(`PRODUCTION_BACKEND_URL = "https://spicikles.onrender.com"`). It is read by:

| Reader | What it does with it |
|---|---|
| `frontend/next.config.mjs` | the `/api` + `/uploads` rewrites **and** the CSP `connect-src` list |
| `frontend/wrangler.json` | the Worker runtime var |
| `frontend/cloudflare.config.ts` | the typed-config runtime var |
| `frontend/scripts/assert-build-origin.mjs` | the build-time guard (fails the build) |

The default is the **production** origin, not a development address: vinext
inlines `process.env.NEXT_PUBLIC_*` at build time, and the git-ignored `.env`
files do not exist on a CI runner. A build with a loopback origin published a
Worker whose `/api` rewrite pointed at an IP the Cloudflare edge refuses
(Error 1003), so every API call answered 403 while the page shell loaded
normally. `scripts/assert-build-origin.mjs` runs both inside the build (a Vite
plugin) and after it, and checks the CSP and rewrite **in the artifact** as
well as the repository's declarations.

The frontend `lib/api.ts` client always calls `/api/*` — never the backend
directly. This means:
- In development the dev server proxies `/api` to the
  backend origin from `NEXT_PUBLIC_API_URL`
- In production the Worker proxies to `https://spicikles.onrender.com`
- CORS is not needed between frontend and backend in this setup

### Auth Client (`lib/auth.tsx`)

AuthProvider wraps the app and exposes:
- `user`, `role`, `authStatus` — current state
- `login(email, password)` — calls `/auth/login`; the **backend** sets the
  HttpOnly cookies and the browser applies them. The client never mirrors a
  token into `document.cookie` (F-03) — a script-readable copy of the access
  token is an XSS payload, not a convenience.
- `register(...)` — calls `/auth/register`
- `logout()` — calls `/auth/logout`, clears cookies, redirects to `/`

### API Client (`lib/api.ts`)

- Automatic 401 → token refresh → retry (deduplicated via shared `refreshing` promise)
- **`SESSION_ENDPOINTS`** — endpoints whose 401 is their own answer (`/auth/login`, `/auth/register`, `/auth/refresh`, `/help/threads/unlock`, …). A 401 from one of these never triggers the refresh path or the global `auth-expired` dispatch; it is reported verbatim
- Backend health probe (30s interval) with `BACKEND_OFFLINE` error propagation
- Rate limit handling (`429` with `Retry-After` header)
- Dispatches `auth-expired` window event on session expiry

### Real-time Client (`lib/socket.ts`)

- Connects **same-origin through the `/api` proxy** (`path: "/api/socket.io"`),
  never directly to the backend host
- The HttpOnly `access_token` cookie authenticates the connection. The browser
  cannot read that cookie, so the client cannot put it in `auth` — the cookie
  travels with the same-origin request and the backend reads it server-side
- `transports: ["polling", "websocket"]` — **polling first**. The WebSocket
  upgrade does not survive the proxy (the upgrade headers are not relayed, so
  the backend answers the upgrade with 400), and listing polling first means
  socket.io establishes an authenticated session over long-polling and only
  then attempts the upgrade. A failed upgrade leaves the working polling
  connection in place
- Auto-reconnects with exponential backoff (1s–30s)
- Events consumed by the app: `notification`, `chat_message`, `user_typing`,
  `user_typing_stop`, `messages_read`, `user_online`, `user_offline`
- Singleton pattern — single socket connection per session

---

## Backend Architecture

### Stack

| Layer | Technology |
|---|---|
| Framework | FastAPI 0.141 + Uvicorn |
| ORM | SQLAlchemy 2.0 (async) + asyncpg |
| Spatial | GeoAlchemy2 (PostGIS geography) |
| Cache | Redis (optional, `redis.asyncio`) |
| Auth | python-jose (JWT HS256), bcrypt |
| 2FA | pyotp (TOTP) + qrcode |
| Scraping | httpx + BeautifulSoup4 + lxml |
| Scheduling | APScheduler (AsyncIO) |
| Email | SendGrid |
| AI | OpenRouter (Ling 3.0 Flash, free tier) |
| Real-time | python-socketio (ASGI) |

### Application Bootstrap (`main.py`)

```
1. Create async engine (no schema changes at startup; migrations are an explicit operator action or explicit `RUN_MIGRATIONS_ON_STARTUP` opt-in)
2. Start APScheduler (daily scrape at 06:00 + 18:00 IST + hourly health check)
3. Run initial daily_scrape() (failures logged, not fatal)
4. Yield → serve requests
5. On shutdown: close Redis connection
```

Socket.IO wraps FastAPI as the ASGI entry point:
```python
app = socketio.ASGIApp(sio, other_asgi_app=_fastapi_app, socketio_path="socket.io")
```

### Routers (19 active)

| Router | Prefix | Purpose |
|---|---|---|
| `auth` | `/auth` | Register, login, logout, refresh, 2FA, password/username change |
| `rates` | `/rates` | Live rates, historical rates, AI insights |
| `profit` | `/profit` | Save/list profit analyses, live computation |
| `traders` | `/traders` | Trader directory, search, profile, store location (pin + city-level manual upload), **bids CRUD + expressions** |
| `marketplace` | `/marketplace` | Public bid listings and product detail |
| `chat` | `/chat` | Messaging between farmers and traders |
| `notifications` | `/notifications` | CRUD notifications, preferences, mark-read |
| `analytics` | `/analytics` | Market analytics, charts data |
| `calendar` | `/calendar` | Farming calendar events |
| `contact` | `/contact` | Contact form submissions |
| `help` | `/help` | Widget tickets: submit (anonymous or session-linked), 2FA-gated reply unlock, session threads |
| `reviews` | `/reviews` | App rating: submit/replace (`POST`), own review (`GET /me`), admin aggregate (`GET /summary`, `reviews.read`) |
| `geo` | `/geo` | Geocoding, nearby traders, zone lookup |
| `admin` | `/admin` | Admin dashboard stats, user management; sub-routers under `routers/admin/` (users, support, reports, listings, verification, announcements, audit, …) |
| `users` | `/users` | User profile, settings, privacy |
| `settings` | `/settings` | User preferences (commodities, theme, currency) |
| `upload` | `/upload` | File upload (avatars, images) |
| `activity` | `/activity` | Activity logging |
| `scraper_health` | `/admin` | Scraper health monitoring |

### Services

| Service | Purpose |
|---|---|
| `socket_service` | Socket.IO server, rooms, emit helpers |
| `profit_analysis` | Deterministic profit calculator (pure functions) |
| `ai_service` | OpenRouter commodity insights (optional) |
| `notification_service` | Create + push notifications via Socket.IO |
| `scraper_service` | BaseScraper class, retry logic, error logging |
| `geo_service` | Geocoding, distance calculations, server-side city resolution (24 h TTL cache, ~110 m / ~1 km publication rounding) |
| `totp_service` | TOTP secret generation, backup codes |
| `email_service` | SendGrid email sending (recovery codes, alerts, support reply copies) |

---

## Database Schema

Supabase-hosted PostgreSQL (PostGIS; ap-south-1 pooler). **28 application
tables** defined via Alembic migrations (baseline: `8d0af3ac3a79`; help desk:
`e8f9b2c4a6d7`; app reviews: `b2c3d4e5f6a7`; trader city location:
`c4d5e6f7a8b9`), plus Alembic's own `alembic_version` bookkeeping table. The
two removed-payment tables (`user_usage_logs`, `subscription_events`) were
**dropped** — the models are gone and the tables do not exist in the database.

### Core Tables

```
users                    # id, email, name, password_hash, role, 2FA fields
├── traders              # user_id→users, store_name, location(PostGIS), zone,
│                        #   location_method('pin'|'city'), manual_city/state/
│                        #   country/landmark_note, location_updated_at
│   └── trader_bids      # trader_id→traders, commodity, bid_price_per_kg,
│       │                #   id (UUID, server only) + public_id (16 chars, browser-safe)
│       └── bid_expressions  # trader_bid_id→trader_bids, farmer_id→users,
│           │                #   and bid_public_id so the client can join it to a listing
│           └── messages     # sender_id→users, receiver_id→users
```

### Rate Tables

```
live_rates               # commodity, price_per_kg, source, scraped_at (unique per commodity)
historical_rates         # commodity, price_per_kg, date (time-series)
scrape_error_logs        # source_name, error_type, raw_message, occurred_at
```

### User Extension Tables

```
notification_preferences # user_id, push/email/sound, quiet_hours, per_type(JSONB)
notification             # user_id, type, title, body, metadata(JSONB), is_read
user_settings            # user_id, preferred_commodities, theme, language, currency
privacy_settings         # user_id, profile_discoverable, show_approximate_location
active_sessions          # user_id, device_info, ip_address, last_active
totp_backup_codes        # user_id, code_hash, used
recovery_requests        # user_id, recovery_code, expires_at, used
```

### Help Desk Tables (server-only — force RLS, no permissive policy)

```
help_tickets             # user_id→users (nullable), contact_email, topic, message, status(open/answered/closed)
└── help_replies         # ticket_id→help_tickets, author_id→users, body, email_sent
```

### App Review Table (server-only — force RLS, no permissive policy)

```
app_reviews              # user_id→users UNIQUE (one review per account, editable), overall_rating 1–5 CHECK, comment, timestamps
```

### Transaction & Analysis Tables

```
transaction_logs         # farmer_id→users, commodity, qty_kg, price_per_kg, total_revenue(computed)
profit_analyses          # farmer_id→users, spice, raw/processed weights, costs, server-computed results
```

### Key Relationships

```
User ──1:1── Trader ──1:N── TraderBid ──1:N── BidExpression ──1:N── Message
User ──1:N── TransactionLog
User ──1:N── ProfitAnalysis
User ──1:N── Notification
User ──1:1── UserSettings
User ──1:1── PrivacySettings
User ──1:1── NotificationPreference
User ──0:N── HelpTicket ──1:N── HelpReply   # contact_email match can backfill user_id on anonymous tickets
User ──1:1── AppReview                      # unique user_id; the submission replaces, never accumulates
```

### Spatial Data

- `traders.location` — PostGIS `Geography(POINT, 4326)` for proximity queries
- Supports "find nearby traders" via PostGIS `ST_DWithin` / `ST_Distance` queries (the distance is computed by the database, not in Python)
- **Publication resolution (privacy contract):** city-method traders store a 2-decimal (~1 km) centroid instead of any precise pin; pin-method coordinates are rounded to ~110 m in the API response; `show_approximate_location=false` removes coordinates entirely; `profile_discoverable=false` removes the trader from map SQL and 404s the detail endpoint for non-owners

---

## API Design

### Conventions

- **Base path**: `/api` (via the Worker proxy) or root in direct backend access
- **Auth**: Bearer token in `Authorization` header OR `access_token` HttpOnly cookie
- **Roles**: `farmer`, `trader`, `admin` — enforced via `require_role()` dependency
- **Bid identity**: a bid has two ids — the internal UUID `id` (server only)
  and a 16-char `public_id`. **Only `public_id` may appear in a URL, a
  response the browser reads, or a rendered page.** Every bid endpoint
  accepts either form through `app/services/bid_identity.py`, so a request
  that addresses a bid by `id` works — but a response that *omits* `public_id`
  leaves the client with no usable identifier at all, and every request it
  builds from that (`/bids/undefined`) is a 404. `bid_expressions` therefore
  carries `bid_public_id` so the two sides join on the same key.
- **Response format**: JSON with consistent error shape:
  ```json
  { "detail": "Error message", "code": "ERROR_CODE" }
  ```
- **Rate limiting**: In-memory per-key (10 req/min per IP on auth endpoints)
- **Validation**: 422 responses with field-level detail on request validation failure

### Key Endpoints

```
POST   /auth/register          Create account (rate-limited: 5/5hr per IP)
POST   /auth/login             Get access + refresh tokens (rate-limited)
POST   /auth/logout            Clear cookies
POST   /auth/refresh           Rotate tokens
GET    /auth/me                Current user profile
POST   /auth/change-password   24h cooldown
POST   /auth/change-username   24h cooldown

GET    /rates/live             Cached in Redis, fresh from DB on miss
GET    /rates/history          Historical data by commodity + date range
GET    /rates/insight/:commodity  AI-powered market insight (optional)

POST   /profit/analyze         Compute profit (server-side engine)
POST   /profit/save            Persist analysis
GET    /profit/history         List saved analyses

GET    /marketplace/listings    Active bids with filters
GET    /marketplace/product/{id}  Product detail (accepts the bid's public_id)

POST   /traders/bids            Create a bid (trader, verified)
GET    /traders/bids/mine       The trader's own bids — exposes public_id only
GET    /traders/bids/incoming   Expressions of interest on the trader's bids
POST   /traders/bids/express    Farmer expresses interest in a bid (409 on duplicate)
PATCH  /traders/expressions/{id} Update an expression's status
POST   /traders/bids/{public_id}/upload  Attach a photo to a bid

GET    /traders                Directory with location search
GET    /traders/:id            Trader profile (404 when profile_discoverable=false, unless owner/admin)
PATCH  /traders/location       Precise pin (legacy; ~110 m publication rounding)
PATCH  /traders/location/city  City-level manual upload — server resolves via Nominatim, stores ~1 km centroid (5/h per trader)
DELETE /traders/location       Remove all location data (trader's choice)

GET    /chat/conversations                    The caller's conversations (unread counts)
GET    /chat/conversations/by-expression/{id} One conversation (404/403 when not a participant)
GET    /chat/conversations/by-bid/{bid_id}    The conversation attached to a bid
GET    /chat/conversations/{expression_id}/messages  Thread; marks unread messages read
POST   /chat/conversations/{expression_id}/messages  Send a message

POST   /help/submit            Widget ticket (5/h per IP and per email; anonymous or session-linked)
POST   /help/threads/unlock    TOTP-gated reply reading (generic refusal, 5/5h per IP+email)
GET    /help/threads           Signed-in user reads own threads with the session alone

POST   /reviews                Create/replace the caller's rating (201 first time, 200 on revisit; 5/h per user)
GET    /reviews/me             The caller's own review, or null before they rate
GET    /reviews/summary        Aggregate + recent comments (reviews.read)

GET    /admin/support          Inbox list (support.read)
GET    /admin/support/summary  Open/answered/closed counts (before /{id} route)
GET    /admin/support/{id}     Ticket + replies
POST   /admin/support/{id}/reply   Store reply, flip open→answered, optional SendGrid copy
PATCH  /admin/support/{id}/status  open ↔ answered → closed, closed reopenable (audited)

POST   /upload                 File upload (multipart)
```

---

## Authentication Flow

### Login

```
1. Client POST /auth/login { email, password }
2. Server: rate-limit check → bcrypt verify
3. If user.two_factor_enabled:
   a. Generate temp token (5min expiry, type="2fa_pending")
   b. Return { access_token: tempToken, refresh_token: "", requires_2fa: true }
   c. Client shows 2FA input screen
   d. Client POST /auth/login/2fa { temp_token, code }
   e. Server verifies TOTP code or backup code
   f. Server sets HttpOnly cookies + returns full tokens
4. If 2FA not enabled:
   a. Generate tokens, set HttpOnly cookies
   b. Return TokenResponse { access_token, refresh_token }
5. The browser applies the backend's `Set-Cookie` — the client does not and
   must not write the tokens into `document.cookie` (F-03)
```

### Request Auth

```
1. Client sends request with credentials: "include"
2. Cookie access_token is auto-attached
3. Backend deps.get_current_user():
   a. Check cookie → fallback to Bearer header
   b. Decode JWT (HS256, verify type=access)
   c. Look up user in DB
   d. Return User model
```

### Token Refresh

```
1. Client receives 401 on any API call
2. lib/api.ts deduplicates refresh via shared Promise
3. POST /auth/refresh with refresh_token cookie
4. Server validates refresh token → issues new pair
5. Client retries original request
6. If refresh fails → dispatch "auth-expired" event → redirect to login
```

### Roles

```
get_current_user()  → verifies JWT, loads User
require_role("farmer", "trader") → decorator that checks user.role
admin endpoints     → require_role("admin")
```

### 2FA (TOTP)

```
Setup:
1. POST /settings/2fa/setup → generates secret, qr_uri, 2 backup_codes
2. Frontend renders QR code via qrcode.toDataURL()
3. User scans with authenticator app
4. POST /settings/2fa/verify with 6-digit code OR backup code
5. 2FA enabled on account

Login:
1. POST /auth/login → returns requires_2fa + temp_token
2. User enters TOTP code or backup code
3. POST /auth/login/2fa → returns full tokens

Recovery:
1. POST /auth/2fa/recovery-request → email sent to admin
2. Admin: POST /admin/send-recovery-code → 6-digit code emailed to user (24h expiry)
3. User: POST /auth/2fa/recovery-verify → 2FA disabled, tokens issued
```

- `pyotp` generates TOTP secrets
- Backup codes stored as SHA-256 hashes in `totp_backup_codes` (single-use)
- Recovery codes stored in `recovery_requests` with `expires_at` + `used` flag
- QR code generation via `qrcode` (client-side `toDataURL()`)

---

## Real-time System

### Socket.IO Server

```
ASGI App = socketio.ASGIApp(sio, other_asgi_app=fastapi_app)

Connection flow:
1. Client connects to the SAME ORIGIN through the proxy:
   io("/", { path: "/api/socket.io", transports: ["polling","websocket"], withCredentials: true })
2. Server reads the HttpOnly `access_token` cookie from the request headers
   (an explicit `auth.token` is also accepted for non-browser clients)
3. Server decodes the JWT → verifies type=access, the token version and the
   account state → stores { user_id, role } in the session
4. Client joins room: user:{user_id}
5. Traders also join: trader:{user_id} (legacy room)
```

> **Why the proxy.** The `access_token` cookie is issued without a `Domain`
> attribute, so the browser scopes it to the exact host that received it (the
> Worker). A direct connection from the Worker origin to
> `https://spicikles.onrender.com` is a *different* origin, the cookie is
> never sent, and the backend refuses the connection with
> `44 {"message":"Authentication required"}`. `withCredentials` does not carry
> a cookie across origins — it only sends cookies that already belong to the
> target origin. Through the proxy the request is same-origin, so the cookie
> is sent and the connection authenticates.

### Events

There are **no conversation rooms**. Every event is scoped to the participants'
`user:{id}` rooms, which is what keeps a conversation private without a join
protocol.

| Direction | Event | Payload | Room |
|---|---|---|---|
| Server→Client | `notification` | `{ type, title, body, metadata }` | `user:{id}` |
| Server→Client | `chat_message` | `{ id, sender_id, receiver_id, expression_id, content, created_at, … }` | `user:{id}` |
| Server→Client | `user_online` | `{ user_id }` | broadcast |
| Server→Client | `user_offline` | `{ user_id }` | broadcast |
| Server→Client | `user_typing` | `{ user_id, expression_id }` | the **other** participant only |
| Server→Client | `user_typing_stop` | `{ user_id, expression_id }` | the **other** participant only |
| Server→Client | `messages_read` | `{ reader_id, expression_id }` | the **other** participant only |
| Server→Client | `bid_status_updated` | `{ expression_id, status }` | the participants only (never global) |
| Server→Client | `new_bid` | `{ trader, commodity, price }` | `trader:{id}` (legacy) |
| Server→Client | `pong` | — | sid |
| Client→Server | `typing_start` | `{ expression_id }` | fanned out to the other participant |
| Client→Server | `typing_stop` | `{ expression_id }` | fanned out to the other participant |
| Client→Server | `mark_read` | `{ expression_id }` | read receipt to the other participant |
| Client→Server | `ping` | — | — |

### Client Connection

```typescript
socket = io("/", {
  path: "/api/socket.io",        // SAME-ORIGIN through the /api proxy
  transports: ["polling", "websocket"], // polling first: the WS upgrade
                                        // does not survive the proxy
  withCredentials: true,         // same-origin → the HttpOnly cookie is sent
  reconnection: true,            // infinite retries
  reconnectionDelayMax: 30000,
});
```

### Use Cases

- **Live notifications**: New bid received, bid accepted/rejected, price alerts
- **Real-time chat**: Farmer↔Trader messaging within bid expressions
- **Typing indicators**: Real-time typing status per conversation (1.5s timeout)
- **Online/offline status**: Server tracks connected SIDs; broadcasts join/leave
- **Read receipts**: Three states — sending (optimistic), sent (server confirmed), read (recipient viewed)
- **Price updates**: Push notification when scrapers update live rates

---

## Scraping Pipeline

### Architecture

```
APScheduler (06:00 + 18:00 IST) + Hourly Health Check
        │
        ▼
┌───────────────────────────────────┐
│         daily_scrape()            │
│  ┌─────────┐ ┌─────────┐        │
│  │ spiceBoard│ │  IPSTA  │        │  Run all 4 in parallel
│  │ (cardamom)│ │ (pepper)│        │  via asyncio.gather()
│  └────┬─────┘ └────┬────┘        │
│       │            │              │
│  ┌────┴─────┐ ┌────┴─────┐      │
│  │ turmeric │ │  nutmeg  │      │
│  └────┬─────┘ └────┬─────┘      │
│       └─────┬──────┘            │
│             ▼                    │
│   Circuit Breaker Check          │
│   (5 failures → open → skip)    │
│             │                    │
│             ▼                    │
│    scrape_with_retry             │
│    (exponential backoff)         │
│             │                    │
│             ▼                    │
│   Update Health Tracker          │
│   (success/failure/consecutive)  │
│             │                    │
│             ▼                    │
│   Upsert LiveRate + Historical   │
│             │                    │
│             ▼                    │
│   Clear Redis "live_rates" cache │
│             │                    │
│             ▼                    │
│   Cleanup old ScrapeErrorLogs    │
│   (90-day retention)             │
└───────────────────────────────────┘

┌───────────────────────────────────┐
│   check_scraper_health()         │
│   (hourly)                        │
│   • Per-scraper health status     │
│   • Stale data detection (24h)    │
│   • Broadcast critical alerts     │
└───────────────────────────────────┘
```

### Scrapers

| Scraper | Source | Target Commodities |
|---|---|---|
| `SpicesBoardScraper` | indianspices.com | Small & large cardamom |
| `IpstaScraper` | commoditymarketlive.com | Black pepper |
| `TurmericScraper` | commoditymarketlive.com | Turmeric (mandi prices) |
| `NutmegScraper` | kisandeals.com | Nutmeg |

### Error Handling

- Circuit breaker pattern: 5 consecutive failures → open circuit → skip scrapes for 300s → half-open → test request → close on success
- Exponential backoff on retries (2s → 4s → 8s → 16s → 32s, max 5 attempts)
- Per-scraper health tracking: total runs, successes, failures, consecutive failures, last success time, circuit state
- Stale data detection: flags data older than 24 hours
- Health endpoint: `GET /admin/scraper-health`
- Each scraper logs to `scrape_error_logs` table
- Failed scrapers trigger SendGrid email alert to admin
- 90-day cleanup of old error logs
- Redis cache invalidated after each scrape run
- All 4 scrapers run in parallel — one failure does not block others

---

## Deployment

### Production Topology

```
Client ──HTTPS──► Cloudflare Worker (spicikles-frontend)
                    vinext build · same-origin /api + /api/socket.io proxy
                          │
                          └──HTTPS──► Render service (backend/)
                                       FastAPI + Socket.IO ASGI app
                                          │
                                          ├──► Supabase PostgreSQL (ap-south-1 pooler)
                                          └──► Redis (optional; degrades gracefully)
```

| Piece | Where it runs | Deployed from | Authoritative guide |
|---|---|---|---|
| Frontend | Cloudflare Worker (`spicikles-frontend.jibujewin125.workers.dev`) | `cd frontend; npm run build:vinext; npm run deploy:vinext` | `frontend/DEPLOYMENT.md`, `frontend/CLOUDFLARE_SETUP.md` |
| Backend | Render web service (`https://spicikles.onrender.com`), Docker runtime, root directory `backend/` | auto-deploy on push to `main` (or Manual Deploy in the dashboard) | `render-manual-deployment-guide.md` |
| Database | Supabase PostgreSQL (`awnxuozplkeiwbcwstsc.supabase.co`, ap-south-1 pooler) | Alembic migrations, run by the operator | `backend/docs/MIGRATION_RUNBOOK.md` |
| Cache | Redis (optional) | — | — |

**There is no Docker Compose in production, and there are no compose files in
the repository any more.** `backend/Dockerfile` still exists and is what Render
builds; `infra/` holds only the keep-alive worker.

### Network Flow

```
Client → Cloudflare Worker (https://spicikles-frontend.jibujewin125.workers.dev)
           │
           ├── /api/*         → rewrite to https://spicikles.onrender.com/:path*
           ├── /api/socket.io → Socket.IO (polling first) to the same origin
           └── /uploads/*     → rewrite to https://spicikles.onrender.com/uploads/*

Render (Backend)
           │
           ├── PostgreSQL → Supabase (awnxuozplkeiwbcwstsc.supabase.co)
           └── Redis      → optional
```

### CI/CD Pipeline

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

There is **no `deploy.yml`** — deployment is not automated from CI. The
backend auto-deploys when `main` is pushed; the frontend is deployed by hand
from a machine that holds the Cloudflare credentials
(`npm run deploy:vinext`).

### Environment Variables

**Backend** (12):
`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `SENDGRID_API_KEY`, `ALERT_EMAIL_FROM`, `ALERT_EMAIL_TO`, `FRONTEND_URL`, `CORS_ORIGINS`, `APP_NAME`, `DEBUG`, `TRANSPORT_BASE_RATE_PER_KM`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `OPENROUTER_API_KEY`

**Frontend** (2):
`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`

> `NEXT_PUBLIC_MAPBOX_TOKEN` is **not** used — the maps are Leaflet +
> OpenStreetMap. The backend origin also has a code-level default
> (`frontend/lib/backend-origin.js`), so a build with no environment at all
> still points at production.

### Ports

| Service | Development | Production |
|---|---|---|
| Frontend | 6174 (`npm run dev`) | Cloudflare Worker (HTTPS, no port) |
| Backend | 8000 (`uvicorn`) | Render (HTTPS, no port) |
| PostgreSQL | 5432 | Supabase pooler 5432 |
| Redis | 6379 | optional |

---

## Security Layers

### 1. Transport Security
- HSTS with 2-year max-age, includeSubDomains, preload
- HTTPS enforced in production (`Secure` cookie flag)

### 2. Content Security Policy
```
default-src 'self'
script-src 'self' 'unsafe-eval' 'unsafe-inline'
connect-src 'self' {backend} {ws} {supabase} {supabase_ws}
frame-ancestors 'none'
form-action 'self'
```

### 3. HTTP Headers (all responses)
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`

### 4. Authentication Security
- Passwords: bcrypt (auto-salted)
- JWT: HS256 with validated secret (rejects default/empty in production)
- Tokens: HttpOnly + Secure + SameSite=Lax cookies
- Access token: 30-minute expiry
- Refresh token: 7-day expiry, rotated on every use
- Login rate limiting: 5 attempts per IP per 5 hours
- Registration rate limiting: 5 attempts per IP per 5 hours

### 5. Account Security
- Password change cooldown: 24 hours
- Username change cooldown: 24 hours
- 2FA support (TOTP) with backup codes
- Active session tracking (device + IP)

### 6. API Security
- Role-based access control (farmer, trader, admin)
- Request validation via Pydantic models
- Global exception handler (no stack traces in production)
- CORS whitelist (comma-separated origins)

### 7. Data Security
- Environment variables for all secrets (`.env` files)
- No secrets in source code
- Scraper error logs retained 90 days then cleaned
- Supabase RLS (configured at database level)
- Help desk tables are **server-only**: `infrastructure/migrations/007_help_desk_rls.sql` applies `REVOKE` + `FORCE ROW LEVEL SECURITY` on `help_tickets`/`help_replies` with no permissive policy, wired into `scripts/apply_rls.py`; only the backend's own DB role reaches them
- The `app_reviews` table follows the same server-only posture inside its Alembic migration (`b2c3d4e5f6a7`): `REVOKE` from `anon`/`authenticated`, `ENABLE` + `FORCE` RLS, no policy; aggregate reads additionally require the `reviews.read` permission in the router

### 8. Input Sanitization
- Frontend: `lib/sanitize.ts` for XSS prevention
- Backend: Pydantic validation on all request bodies
- File uploads: re-encoded to an upright, bounded JPEG, restricted to the `avatars`/`listings` buckets (Supabase Storage) or the `uploads/` directory (disk fallback), served as static files

### 9. Anti-Enumeration (help desk)
- Thread unlock answers the same generic `SUPPORT_UNLOCK_FAILED` (401) for an unknown email, an account without 2FA, or a wrong code — one shape, no oracle
- The refusal path burns a `pyotp` verify against a stand-in secret (`"Q"*32`) so an unknown address costs the same wall time as a wrong code
- The TOTP used is verified, never consumed; the 2FA note in the success copy is shown to everyone, so submitting can't reveal whether an address has an account or 2FA
- Budgets: 5 submits/hour per IP **and** per email; 5 unlock attempts/5h per IP+email; reply bodies never enter the audit log
- Anonymous tickets are linked to a real account only when the address matches (admin-facing context, never revealed to the sender)

---

## Profit Analysis Engine

Deterministic, pure-function calculator mirrored between frontend and backend:

```
frontend/lib/profitAnalysis.ts  ←→  backend/app/services/profit_analysis.py
```

### Core Formulas
```
ratioX         = rawWeight / processedWeight
yieldPercent   = (processedWeight / rawWeight) × 100
totalCost      = (rawWeight × rawCostPerKg) + processingCost + ΣadvancedCosts
revenue        = processedWeight × sellingPricePerKg
profit         = revenue - totalCost
profitMargin   = (profit / revenue) × 100
breakEvenPrice = totalCost / processedWeight
```

### Assessment Scale
```
JACKPOT      → yield ≥ max×1.2 AND margin ≥ 35%
EXCELLENT    → yield ≥ max×1.1 AND margin ≥ 20%
GOOD         → yield within range AND margin ≥ 10%
AVERAGE      → yield within range AND margin ≥ 0%
BAD          → yield below min OR margin negative
WORST_DEAL   → margin ≤ -20%
INVALID      → missing expected yield bounds
```

The frontend engine provides instant preview; the backend engine computes the authoritative result stored in `profit_analyses`.

---

## Tech Debt / Removed Features

The codebase contains `PAYMENT_GATE_REMOVED` markers indicating a previously integrated Razorpay subscription system that was removed on 2026-07-24. The models, the tables and the `RAZORPAY_*` env vars are **gone** — only the markers and the reinstatement notes in `backend/app/middleware/token_guard.py` and `backend/app/core/config.py` remain.
