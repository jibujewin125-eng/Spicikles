# Spicikles — Architecture

Full-stack spice trading platform connecting Kerala spice farmers with verified traders.

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENTS                                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │  Browser SPA │  │  Mobile      │  │  Admin Panel │              │
│  │  (Next.js)   │  │  (Responsive)│  │  (/admin)    │              │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘              │
└─────────┼─────────────────┼─────────────────┼──────────────────────┘
          │ HTTP/WS :6174   │                 │
          ▼                 ▼                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    NEXT.JS FRONTEND (:6174)                         │
│  /api/* → proxy rewrite to :8000                                   │
│  /socket.io/* → WebSocket proxy                                    │
│  /uploads/* → static file proxy                                    │
└────────────────────────────┬────────────────────────────────────────┘
                             │ HTTP + WebSocket
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    FASTAPI BACKEND (:8000)                           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐              │
│  │  Auth    │ │  Rates   │ │ Marketplace│ │  Chat   │    ...14      │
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
│  │     asyncpg · GeoAlchemy2 · 29 models             │              │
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
└─────────────────────┬───────────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    SUPABASE POSTGRESQL                               │
│  awnxuozplkeiwbcwstsc.supabase.co                                  │
│  TimescaleDB · PostGIS · 16+ tables · asyncpg                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Frontend Architecture

### Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, `output: standalone`) |
| UI | React 19, Tailwind CSS 3.4, Radix UI primitives |
| Maps | Leaflet + react-leaflet + Supercluster clustering |
| Charts | Recharts |
| i18n | next-intl (locale-based routing `[locale]/`) |
| State | React Context (`AuthProvider`, `NotificationContext`) |
| Real-time | socket.io-client |
| Testing | Vitest (unit), Playwright (e2e) |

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

Next.js rewrites handle the backend proxy in production:

```
/api/:path*        →  https://spicikles.onrender.com/:path*
/uploads/:path*    →  https://spicikles.onrender.com/uploads/:path*
```

The frontend `lib/api.ts` client always calls `/api/*` — never the backend directly. This means:
- In development the Next.js dev server proxies `/api` to the
  backend origin from `NEXT_PUBLIC_API_URL`
- In Docker/production, the frontend container proxies to the backend container
- CORS is not needed between frontend and backend in this setup

### Auth Client (`lib/auth.tsx`)

AuthProvider wraps the app and exposes:
- `user`, `role`, `authStatus` — current state
- `login(email, password)` — calls `/auth/login`, sets cookies via `document.cookie`
- `register(...)` — calls `/auth/register`
- `logout()` — calls `/auth/logout`, clears cookies, redirects to `/`

### API Client (`lib/api.ts`)

- Automatic 401 → token refresh → retry (deduplicated via shared `refreshing` promise)
- **`SESSION_ENDPOINTS`** — endpoints whose 401 is their own answer (`/auth/login`, `/auth/register`, `/auth/refresh`, `/help/threads/unlock`, …). A 401 from one of these never triggers the refresh path or the global `auth-expired` dispatch; it is reported verbatim
- Backend health probe (30s interval) with `BACKEND_OFFLINE` error propagation
- Rate limit handling (`429` with `Retry-After` header)
- Dispatches `auth-expired` window event on session expiry

### Real-time Client (`lib/socket.ts`)

- Connects with JWT from `access_token` cookie
- Auto-reconnects with exponential backoff (1s–30s)
- Events: `notification`, `chat_message`, `pong`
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

### Routers (18 active)

| Router | Prefix | Purpose |
|---|---|---|
| `auth` | `/auth` | Register, login, logout, refresh, 2FA, password/username change |
| `rates` | `/rates` | Live rates, historical rates, AI insights |
| `profit` | `/profit` | Save/list profit analyses, live computation |
| `traders` | `/traders` | Trader directory, search, profile, store location (pin + city-level manual upload) |
| `marketplace` | `/marketplace` | Browse bids, place expressions of interest |
| `chat` | `/chat` | Messaging between farmers and traders |
| `notifications` | `/notifications` | CRUD notifications, preferences, mark-read |
| `analytics` | `/analytics` | Market analytics, charts data |
| `calendar` | `/calendar` | Farming calendar events |
| `contact` | `/contact` | Contact form submissions |
| `help` | `/help` | Widget tickets: submit (anonymous or session-linked), 2FA-gated reply unlock, session threads |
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

Supabase-hosted PostgreSQL (TimescaleDB + PostGIS). 30 tables defined via Alembic migrations (baseline: `8d0af3ac3a79`; help desk: `e8f9b2c4a6d7`; app reviews: `b2c3d4e5f6a7`; trader city location: `c4d5e6f7a8b9`) — 28 active, two removed-payment stubs.

### Core Tables

```
users                    # id, email, name, password_hash, role, 2FA fields
├── traders              # user_id→users, store_name, location(PostGIS), zone,
│                        #   location_method('pin'|'city'), manual_city/state/
│                        #   country/landmark_note, location_updated_at
│   └── trader_bids      # trader_id→traders, commodity, bid_price_per_kg
│       └── bid_expressions  # trader_bid_id→trader_bids, farmer_id→users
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
- Supports "find nearby traders" via Haversine distance calculations
- **Publication resolution (privacy contract):** city-method traders store a 2-decimal (~1 km) centroid instead of any precise pin; pin-method coordinates are rounded to ~110 m in the API response; `show_approximate_location=false` removes coordinates entirely; `profile_discoverable=false` removes the trader from map SQL and 404s the detail endpoint for non-owners

---

## API Design

### Conventions

- **Base path**: `/api` (via Next.js proxy) or root in direct backend access
- **Auth**: Bearer token in `Authorization` header OR `access_token` HttpOnly cookie
- **Roles**: `farmer`, `trader`, `admin` — enforced via `require_role()` dependency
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

GET    /marketplace/bids       Active bids with filters
POST   /marketplace/express    Place expression of interest

GET    /traders                Directory with location search
GET    /traders/:id            Trader profile (404 when profile_discoverable=false, unless owner/admin)
PATCH  /traders/location       Precise pin (legacy; ~110 m publication rounding)
PATCH  /traders/location/city  City-level manual upload — server resolves via Nominatim, stores ~1 km centroid (5/h per trader)
DELETE /traders/location       Remove all location data (trader's choice)

POST   /chat/send              Send message
GET    /chat/:expressionId     Message thread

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
5. Client also sets cookies via document.cookie (for middleware reads)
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
1. Client connects with auth: { token: "..." }
2. Server decodes JWT → stores { user_id, role } in session
3. Client joins room: user:{user_id}
4. Traders also join: trader:{user_id}
```

### Events

| Direction | Event | Payload | Room |
|---|---|---|---|
| Server→Client | `notification` | `{ type, title, body, metadata }` | `user:{id}` |
| Server→Client | `chat_message` | `{ sender, content, expression_id, id, created_at }` | `conversation:{id}` |
| Server→Client | `new_bid` | `{ trader, commodity, price }` | `trader:{id}` |
| Server→Client | `bid_status_updated` | `{ expression_id, status }` | global |
| Server→Client | `user_online` | `{ user_id }` | `conversation:{id}` |
| Server→Client | `user_offline` | `{ user_id }` | `conversation:{id}` |
| Server→Client | `typing_start` | `{ user_id, conversation_id }` | `conversation:{id}` |
| Server→Client | `typing_stop` | `{ user_id, conversation_id }` | `conversation:{id}` |
| Client→Server | `join_conversation` | `{ conversation_id }` | `conversation:{id}` |
| Client→Server | `leave_conversation` | `{ conversation_id }` | `conversation:{id}` |
| Client→Server | `typing_start` | `{ conversation_id }` | broadcasts to room |
| Client→Server | `typing_stop` | `{ conversation_id }` | broadcasts to room |
| Client→Server | `mark_read` | `{ conversation_id }` | broadcasts to room |
| Client→Server | `ping` | — | — |
| Server→Client | `pong` | — | sid |

### Client Connection

```typescript
socket = io(backendUrl, {
  path: "/socket.io",
  transports: ["websocket", "polling"],
  auth: { token },           // JWT from cookie
  reconnection: true,        // infinite retries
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

### Docker Compose

```yaml
services:
  postgres:    # postgres:16 + PostGIS, port 5432, healthcheck
  redis:       # redis:7-alpine, port 6379, healthcheck
  backend:     # FastAPI multi-stage build, port 8000, non-root user, 2 workers
  frontend:    # Next.js multi-stage build, port 3000, healthcheck

# Production overrides (docker-compose.prod.yml):
#   - Resource limits (CPU/memory) on all services
#   - JSON structured logging
#   - env_file for secrets
#   - restart: always
```

### Service Dependencies

```
postgres (healthy) ──┐
                     ├──► backend ──► frontend
redis (healthy) ─────┘
```

### Network Flow

```
Client → :3000 (Next.js production)
           │
           ├── /api/*     → rewrites to :8000 (backend)
           ├── /socket.io → WebSocket to :8000
           └── /uploads/* → static proxy to :8000

:8000 (Backend)
           │
           ├── PostgreSQL → Supabase (awnxuozplkeiwbcwstsc.supabase.co)
           └── Redis      → localhost:6379
```

### CI/CD Pipeline

```
GitHub Actions
  ├─ ci.yml (on PR/push to main)
  │    ├─ Lint (ruff backend + next lint frontend)
  │    ├─ Backend tests (Postgres + Redis service containers)
  │    ├─ Frontend tests (vitest)
  │    └─ Docker build verification
  └─ deploy.yml (manual trigger)
       ├─ Docker buildx (push to GHCR)
       └─ SSH deploy (alembic upgrade head + docker compose up)
```

### Environment Variables

**Backend** (12):
`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `SENDGRID_API_KEY`, `ALERT_EMAIL_FROM`, `ALERT_EMAIL_TO`, `FRONTEND_URL`, `CORS_ORIGINS`, `APP_NAME`, `DEBUG`, `TRANSPORT_BASE_RATE_PER_KM`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `OPENROUTER_API_KEY`

**Frontend** (2):
`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MAPBOX_TOKEN`, `NEXT_PUBLIC_SUPABASE_URL`

### Ports

| Service | Development | Docker |
|---|---|---|
| Frontend | 6174 (`npm run dev`) | 3000 |
| Backend | 8000 | 8000 |
| PostgreSQL | 5432 | 5432 |
| Redis | 6379 | 6379 |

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

The codebase contains `PAYMENT_GATE_REMOVED` markers indicating a previously integrated Razorpay subscription system that was removed on 2026-07-24. Related tables (`user_usage_logs`, `subscription_events`) and env vars (`RAZORPAY_*`) are preserved as commented-out code for potential reinstatement.
