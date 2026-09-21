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
│  │  Auth    │ │  Rates   │ │ Marketplace│ │  Chat   │  ...16 more  │
│  │  Router  │ │  Router  │ │  Router   │ │  Router  │              │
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
│  │     asyncpg · GeoAlchemy2 · 17+ models            │              │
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
│  tosvyitvlewkwzbueuqs.supabase.co                                  │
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
/api/:path*        →  http://localhost:8000/:path*
/uploads/:path*    →  http://localhost:8000/uploads/:path*
```

The frontend `lib/api.ts` client always calls `/api/*` — never the backend directly. This means:
- In development, Next.js dev server proxies `/api` to `:8000`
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
1. Create async engine + run Base.metadata.create_all
2. Start APScheduler (daily scrape at 06:00 + 18:00 IST)
3. Run initial daily_scrape() (failures logged, not fatal)
4. Yield → serve requests
5. On shutdown: close Redis connection
```

Socket.IO wraps FastAPI as the ASGI entry point:
```python
app = socketio.ASGIApp(sio, other_asgi_app=_fastapi_app, socketio_path="socket.io")
```

### Routers (16 active)

| Router | Prefix | Purpose |
|---|---|---|
| `auth` | `/auth` | Register, login, logout, refresh, 2FA, password/username change |
| `rates` | `/rates` | Live rates, historical rates, AI insights |
| `profit` | `/profit` | Save/list profit analyses, live computation |
| `traders` | `/traders` | Trader directory, search, profile |
| `marketplace` | `/marketplace` | Browse bids, place expressions of interest |
| `chat` | `/chat` | Messaging between farmers and traders |
| `notifications` | `/notifications` | CRUD notifications, preferences, mark-read |
| `analytics` | `/analytics` | Market analytics, charts data |
| `calendar` | `/calendar` | Farming calendar events |
| `contact` | `/contact` | Contact form submissions |
| `geo` | `/geo` | Geocoding, nearby traders, zone lookup |
| `admin` | `/admin` | Admin dashboard stats, user management |
| `users` | `/users` | User profile, settings, privacy |
| `settings` | `/settings` | User preferences (commodities, theme, currency) |
| `upload` | `/upload` | File upload (avatars, images) |
| `activity` | `/activity` | Activity logging |

### Services

| Service | Purpose |
|---|---|
| `socket_service` | Socket.IO server, rooms, emit helpers |
| `profit_analysis` | Deterministic profit calculator (pure functions) |
| `ai_service` | OpenRouter commodity insights (optional) |
| `notification_service` | Create + push notifications via Socket.IO |
| `scraper_service` | BaseScraper class, retry logic, error logging |
| `geo_service` | Geocoding, distance calculations |
| `totp_service` | TOTP secret generation, backup codes |

---

## Database Schema

Supabase-hosted PostgreSQL (TimescaleDB + PostGIS). 16+ tables.

### Core Tables

```
users                    # id, email, name, password_hash, role, 2FA fields
├── traders              # user_id→users, store_name, location(PostGIS), zone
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
```

### Spatial Data

- `traders.location` — PostGIS `Geography(POINT, 4326)` for proximity queries
- Supports "find nearby traders" via Haversine distance calculations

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
GET    /traders/:id            Trader profile

POST   /chat/send              Send message
GET    /chat/:expressionId     Message thread

POST   /upload                 File upload (multipart)
```

---

## Authentication Flow

### Login

```
1. Client POST /auth/login { email, password }
2. Server: rate-limit check → bcrypt verify → generate tokens
3. Server sets HttpOnly cookies:
   - access_token  (30 min, Secure, SameSite=Lax)
   - refresh_token (7 days, Secure, SameSite=Lax)
4. Server returns TokenResponse { access_token, refresh_token }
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

- `pyotp` generates TOTP secrets
- Backup codes stored as bcrypt hashes in `totp_backup_codes`
- QR code generation via `qrcode` + `Pillow`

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
| Server→Client | `chat_message` | `{ sender, content, expression_id }` | `user:{id}` |
| Server→Client | `new_bid` | `{ trader, commodity, price }` | `trader:{id}` |
| Server→Client | `bid_status_updated` | `{ expression_id, status }` | global |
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
- **Price updates**: Push notification when scrapers update live rates

---

## Scraping Pipeline

### Architecture

```
APScheduler (06:00 + 18:00 IST)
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
│    scrape_with_retry(3x, 60s)    │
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
```

### Scrapers

| Scraper | Source | Target Commodities |
|---|---|---|
| `SpicesBoardScraper` | indianspices.com | Small & large cardamom |
| `IpstaScraper` | commoditymarketlive.com | Black pepper |
| `TurmericScraper` | commoditymarketlive.com | Turmeric (mandi prices) |
| `NutmegScraper` | kisandeals.com | Nutmeg |

### Error Handling

- Each scraper runs through `scrape_with_retry(max_retries=3, base_delay=60s)`
- Failed scrapers log to `scrape_error_logs` table
- Failed scrapers trigger SendGrid email alert to admin
- 90-day cleanup of old error logs
- Redis cache invalidated after each scrape run
- All 4 scrapers run in parallel — one failure does not block others

---

## Deployment

### Docker Compose

```yaml
services:
  postgres:    # timescale/timescaledb:2-pg15, port 5432
  redis:       # redis:7-alpine, port 6379
  backend:     # FastAPI app, port 8000, depends_on postgres+redis
  frontend:    # Next.js app, port 3000, depends_on backend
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
           ├── PostgreSQL → Supabase (tosvyitvlewkwzbueuqs.supabase.co)
           └── Redis      → localhost:6379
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

### 8. Input Sanitization
- Frontend: `lib/sanitize.ts` for XSS prevention
- Backend: Pydantic validation on all request bodies
- File uploads: restricted to `uploads/` directory, served as static files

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
