# MEMORY.md — Spicikles / Spicikles

> Context document for AI assistants. Read this before modifying any code.

## Project Overview

Spicikles is a full-stack spice trading platform connecting Indian spice farmers with traders. It features live market rates scraped from government sources, a deterministic profit analyser, trader bidding with real-time chat, geo-based trader discovery, and AI-powered market insights.

**Two user roles:** `farmer` (profit tools, calendar, marketplace) and `trader` (bids, portal, location). An `admin` role exists for dashboard access.

---

## Key Decisions & Rationale

| Decision | Rationale |
|---|---|
| **Profit analyser: full replacement** | Was Razorpay-gated with token system. Replaced with free, deterministic rule-based engine. All financial logic is server-side pure functions. |
| **Frontend engine mirrors backend** | `frontend/lib/profitAnalysis.ts` and `backend/app/services/profit_analysis.py` must stay in sync. Same formulas, thresholds, assessment labels. |
| **User-entered yield benchmarks** | `expected_min_yield` / `expected_max_yield` are farmer estimates, NOT scientific data. API docs must never present them as benchmarks. |
| **Farmer Takeaway only** | Deterministic rule-based text. No LLM involvement in profit results. |
| **Dark theme default** | Brand green `#22c55e` is the primary brand colour; solid fills use `#16a34a`. CSS custom properties in `globals.css` define the full dark/light palette. `.light` class for light mode. |
| **One green, one hue** | Every green resolves to a step of the green ramp in `tailwind.config.js` → `brand`. The app previously had 11 distinct greens and none of the most-used ones was the brand colour. Green **text** must use `text-brand-text` (theme-aware); `text-brand-400`/`text-brand-500` are unreadable on white (1.7–1.9:1). |
| **Logo mark is raster, wordmark is live text** | The mark is a shaded faceted leaf pair, so it stays a transparent PNG (`public/images/spicikles-symbol.png`, 512×512) — a flat SVG would lose the facets. The wordmark is live Fraunces with an amber `i` (`#FAA526`), *not* the artwork, because the only raster source is a JPEG with a baked-in black background that is invisible in light mode. Render both through `components/ui/BrandLogo.tsx` — never inline the logo in a page. |
| **Help desk: 2FA-gated, email-first** | The floating widget files tickets and *reads replies* — email always works; in-widget reading needs either a session (signed-in users) or a live authenticator code (anonymous users). TOTP is verified but never consumed, and the unlock endpoint is deliberately not an oracle: unknown email, no-2FA account and wrong code all answer the same generic `SUPPORT_UNLOCK_FAILED` 401, with a `pyotp` verify against a stand-in secret (`"Q"*32` — length must stay a multiple of 8 in this venv) burning equal time. |
| **Help desk tickets are server-only tables** | `help_tickets` / `help_replies` get `REVOKE`+`FORCE RLS` with **no** permissive policy (see `infrastructure/migrations/007_help_desk_rls.sql`, wired into `scripts/apply_rls.py`). No Supabase client can read a stranger's ticket; the backend reaches them with its own role. |
| **Help desk permissions scale down** | `support.read` / `support.manage` are normal permissions in `ALL_PERMISSIONS`; the `support_officer` role grants exactly them, so a non-`super_admin` can staff the inbox. Reply bodies are deliberately NOT written to the audit log — the audit records that a reply happened, not what it said. |
| **Widget hides in the console** | `HelpWidget` renders on every page except `/admin/*` — operators help, they don't ask. Path resolution strips only real locale segments (`en`), never "any ≤5-char first segment": at runtime next-intl's `as-needed` prefix policy serves locale-less URLs, and a length heuristic unwraps `/admin/support` into `/support` (shipped bug, fixed 2026-10-17). |
| **App reviews: one row per account, admin-only aggregate** | `app_reviews` has a unique `user_id` and the POST is an upsert (201 first time, 200 replace-on-revisit) — a rating is an impression, not a log. A user sees only `GET /reviews/me`; there is deliberately **no public wall**. Aggregates are gated on the `reviews.read` permission (granted to `admin`, `support_officer`, `analyst`). The table is server-only like the support desk (force RLS, no policy). |
| **Trader city location: coarse BEFORE storage, text in — text out** | The manual "type your city" flow never accepts coordinates from the client: the server re-resolves the typed name through Nominatim (24 h cache) and rounds the centroid to ~1 km BEFORE anything hits the DB, permanently overwriting any precise pin. Public map rows carry `place_label` + `landmark_note` + `approximate`; pin-method rows are rounded to ~110 m; both privacy toggles are finally enforced — `show_approximate_location=false` strips coordinates from map rows entirely and `profile_discoverable=false` filters the SQL AND 404s `/traders/:id` for non-owners. The unenforced toggle was a dormant privacy bug; treat any future privacy_settings column as OUT of the box until a router actually reads it. |
| **Map: honest numbers, draggable search dot, location is enough** | The trader sheet shows ZERO invented stats — the old hardcoded `4.8 (124)` / `< 15 min` / `250+` tiles are gone; there is **no per-trader rating** in the schema, so the header carries an honest `New` chip and only real fields (distance, zone, live-bid-until). The sheet is solid white with near-black text in both themes (explicit `bg-white`/`gray-*`, not `bg-card`, which is dark in dark mode). The orange user dot is a **search handle**: draggable, and wherever it drops becomes the centre of the next **20 km** fetch — results load automatically, no re-locate loop. Because of that, `TraderMapView` creates the Leaflet map ONCE per live container (a `setMapNode` state ref, not a `loading`-dependency effect) and moves the marker with `setLatLng` — re-introducing `userCenter` as a map-init dependency tears the map down on every drag. `useGeolocation.refresh()` re-asks the DEVICE while intentionally not touching hook state (this separates an automatic first fix from a manual re-fix); the sessionStorage fix can be stale or just wrong (a browser/OS/VPN can report Tamil Nadu for a Kerala user), so Locate-me is the re-fix. **Eligibility is a shared location, not a live bid:** the map shows a trader when they are verified, have a location, and left `profile_discoverable` on — requiring `active_until > NOW()` hid the only real located trader and no refresh could fix that. Bids are optional via `LEFT JOIN LATERAL` (active first, then latest), which also guarantees ONE marker per trader across multiple bids; `bid_active` drives an honest no-bid sheet ("Not buying now", no invented price, Contact hidden, View Profile primary). Never gate a discovery surface on a transactional state the user did not set; fake smoke/demo rows stay deleted, real location-sharing traders stay visible. **Map-drawing gotchas (found in browser QA):** paint already-fetched results when the marker layer is created — the nearby fetch can beat map initialization, and the redraw effect does not fire on map creation (symptom: "1 traders nearby" over a blank map); keep the open sheet bound to the latest row by id, not a snapshot, or it keeps showing 62 km after geolocation re-centres; a 0 km distance renders "< 1 km", not "—"; and guard overlapping nearby requests with a monotonically increasing id so a slow default-centre response cannot overwrite the geolocation-centred one. |
| **Dev servers: hidden launchers, not agent shells** | Both servers die whenever an agent session restarts if they were started by that session — the durable pattern is the hidden runners in `%TEMP%\opencode` (`run-hidden.vbs` → `start-backend.bat` / `start-frontend.bat`, window style 0, spawned via WMI `Win32_Process.Create`). Visible consoles get closed by hand (`^C^C` in `frontend.log` proved it); hidden ones have nothing to close. Stop them with port-based `taskkill`, relaunch by spawning the bats again. |
| **Turbopack cache keeps deleted files** | Removing/renameing referenced frontend files can leave a 500 with `ENOENT … stat` long after the file is gone, surviving dev-server restarts — the stale content-bucket mapping lives in Turbopack's **persistent** `.next` cache. Purge `.next` (stop server → delete dir → relaunch); a restart alone does not clear it. |
| **Route transition loader** | One global Leaf Lottie overlay for route changes only. `lottie-react@3` ignores the `autoplay` prop when `prefers-reduced-motion: reduce` is set, so playback is started imperatively via `lottieRef` + the engine's `ready` subscription. |
| **Bid public reference** | Bids have two ids: the internal UUID `id` (server only) and a 16-char `public_id`. Only `public_id` may appear in a URL, a rendered page, or a stored filename. `app/services/bid_identity.py` resolves either form. **A response that joins two tables must carry the public reference across the join** — `bid_expressions` therefore exposes `bid_public_id`, because a listing exposes only `public_id` while an expression's `trader_bid_id` is the internal UUID. Grouping a listing against an expression on the internal UUID can never match, so the per-bid list stays empty and the trader never sees who messaged them. |
| **JWT access (30 min) + refresh (7 days)** | HttpOnly cookies + Bearer header fallback. Token type claim (`access`/`refresh`) enforced in `deps.py`. |
| **Alembic migrations** | Schema managed via Alembic. Baseline stamped (`8d0af3ac3a79`). Dev mode auto-upgrades on startup. `Base.metadata.create_all` removed. |
| **TEST_MODE=1 bypasses rate limiting** | Required for pytest. Checked in `rate_limiter.py` via `os.environ.get("TEST_MODE")`. |
| **Payment system removed** | `PAYMENT_GATE_REMOVED` markers throughout. Razorpay, token system, subscription events all stripped. Reinstatement comments left in code. |
| **Redis optional** | `redis.py` has graceful fallback. If unavailable, caching disabled, app continues. |
| **Supabase = DB host only** | Not used for auth. Auth is fully custom JWT. |
| **OpenRouter for AI insights** | Optional. `OPENROUTER_API_KEY` not set = skip AI. Uses `inclusionai/ling-3.0-flash:free` model. |
| **Circuit breaker on scrapers** | 5 consecutive failures → open circuit → skip scrapes for 300s → half-open → test → close. Prevents cascading failures. |
| **Chat UX: optimistic messages** | Messages appear instantly in UI before server confirmation. Status transitions: sending → sent → read. |
| **Socket.IO goes through the proxy** | The browser connects same-origin (`io("/", { path: "/api/socket.io", transports: ["polling","websocket"], withCredentials: true })`). The `access_token` cookie is host-scoped (no `Domain` attribute), so a direct connection to the backend host carries no cookie and is refused with `44 {"message":"Authentication required"}`. Polling is listed first because the WebSocket upgrade does not survive the proxy — the upgrade headers are not relayed and the backend answers the upgrade with 400; listing polling first establishes an authenticated session and a failed upgrade leaves it working. There are no conversation rooms: every event is scoped to the participants' `user:{id}` rooms, which is what keeps a conversation private without a join protocol. |
| **One backend origin, one file** | `frontend/lib/backend-origin.js` is the only place the deployed backend address is written down. The rewrites, the CSP, `wrangler.json`, `cloudflare.config.ts` and the build guard all read it. A build with no `.env` file must still resolve to the **production** origin: a loopback origin produces a Worker whose every API call answers 403 (Cloudflare Error 1003). `npm run build:vinext` fails the build when the artifact points anywhere else. |
| **A failed load is not an empty state** | Every chat helper used to catch its own errors and return `[]`, so a 404, a timeout or a rejection was indistinguishable from "there is nothing here" and rendered as "No conversations yet" / "No messages yet". A trader with three unread messages was told the conversation was empty. Helpers now reject and the UI reports the failure with a retry; the empty state means the list is genuinely empty. The same rule applies per panel — one failing endpoint must not blank a page whose other sections loaded fine. |
| **Deployment is a Worker + Render + Supabase** | The frontend is a Cloudflare Worker built by vinext (`npm run build:vinext`, `npm run deploy:vinext`); the backend is a Render web service (Docker runtime, root directory `backend/`) that auto-deploys on a push to `main`; the database is Supabase PostgreSQL. There are no compose files in the repository and no `deploy.yml`. |
| **CI/CD via GitHub Actions** | `ci.yml`: lint (ruff + eslint), backend tests (disposable Postgres/Redis), frontend tests (vitest), frontend build with the backend-origin guard. Deployment itself is not automated from CI. |

---

## Technical Stack

### Frontend (`:6174` in dev, a Cloudflare Worker in production)
- **Framework:** Next.js 16 (App Router), React 19, TypeScript — built and served by **vinext** (Vite) on a Cloudflare Worker
- **Styling:** Tailwind CSS 3.4, CSS custom properties, Radix UI primitives
- **State:** React Context (`AuthContext`, `NotificationContext`)
- **Maps:** Leaflet + React-Leaflet + Supercluster for clustering
- **Charts:** Recharts
- **Real-time:** Socket.IO client (same-origin through the `/api` proxy)
- **i18n:** next-intl (locale prefix `as-needed`, default `en`)
- **Testing:** Vitest (unit, 152 tests across 24 files), Playwright (e2e, ~40 tests)
- **UI Components:** `components/ui/` (Radix-based), `components/layout/`, `components/{feature}/`, `components/admin/`, floating `components/HelpWidget.tsx`

### Backend (`:8000` in dev, Render in production)
- **Framework:** FastAPI 0.141, Uvicorn
- **ORM:** SQLAlchemy 2.0 async (`asyncpg` driver)
- **Migrations:** Alembic (async, baseline `8d0af3ac3a79`)
- **Geo:** PostGIS via `geoalchemy2` (`Geography` type)
- **Auth:** bcrypt + python-jose (JWT HS256)
- **Scraping:** httpx + BeautifulSoup4 + lxml
- **Scheduler:** APScheduler (cron at 06:00/18:00 IST + hourly health check)
- **Real-time:** python-socketio (ASGI wrapped)
- **2FA:** pyotp + qrcode
- **Email:** SendGrid
- **Testing:** pytest + httpx async client (320 tests collected; they need a **disposable** database — `ALLOW_LIVE_DB_TESTS=1` and a `TEST_DATABASE_URL` whose database name contains `test`)

### Database
- Supabase PostgreSQL 15+ with PostGIS (ap-south-1 pooler; `awnxuozplkeiwbcwstsc.supabase.co`)
- **28 application tables** in `backend/app/models/__init__.py`, managed via Alembic, plus Alembic's own `alembic_version` table. The removed-payment tables (`user_usage_logs`, `subscription_events`) were dropped — the models are gone and the tables do not exist
- Connection pool: `pool_size=10`, `max_overflow=20`, `pool_pre_ping=True`

---

## Database Schema (Key Tables)

| Table | Purpose | Key Columns |
|---|---|---|
| `users` | All users | `id` (UUID PK), `email` (unique), `password_hash`, `role`, `two_factor_enabled`, `avatar_url` |
| `traders` | Trader profiles (1:1 with user) | `user_id` (FK), `store_name`, `verified`, `location` (PostGIS POINT), `zone`, `business_type` |
| `live_rates` | Current scraped prices | `commodity` (unique), `price_per_kg`, `max_price_per_kg`, `source`, `scraped_at` |
| `historical_rates` | Daily price history | `commodity`, `price_per_kg`, `date` |
| `trader_bids` | Active buy offers | `id` (UUID PK, **internal only**), `public_id` (16 chars, unique, **the only id exposed to the browser**), `trader_id` (FK), `commodity`, `bid_price_per_kg`, `active_until` |
| `bid_expressions` | Farmer interest in bids | `farmer_id`, `trader_bid_id`, `yield_qty_kg`, `status` |
| `messages` | Chat messages | `sender_id`, `receiver_id`, `expression_id`, `content`, `is_read` |
| `transaction_logs` | Farmer sale records | `farmer_id`, `commodity`, `qty_kg`, `price_per_kg`, `total_revenue` (computed) |
| `profit_analyses` | Saved profit batches | `farmer_id`, `spice`, inputs + server-computed results (`ratio_x`, `yield_percent`, `profit`, `assessments`) |
| `notifications` | Push/notification center | `user_id`, `type`, `title`, `body`, `metadata_` (JSONB) |
| `notification_preferences` | Per-user notif settings | `push_enabled`, `email_enabled`, `sound_enabled`, `quiet_hours_*`, `per_type` (JSONB) |
| `user_settings` | App preferences | `preferred_commodities`, `theme`, `language`, `currency` |
| `privacy_settings` | Privacy controls | `profile_discoverable`, `show_approximate_location` |
| `active_sessions` | Session tracking | `user_id`, `device_info`, `ip_address`, `last_active` |
| `totp_backup_codes` | 2FA backup codes | `user_id`, `code_hash`, `used` |
| `scrape_error_logs` | Scraper failure audit | `source_name`, `error_type`, `raw_message` |
| `help_tickets` | Support tickets from the widget | `user_id` (FK, nullable — anonymous submits get one via address match, admin-facing only), `contact_email`, `topic` (`cannot_sign_in`, `lost_data`, `two_factor_problem`, `listing_or_trade_problem`, `other`), `message`, `status` (`open`/`answered`/`closed`) |
| `help_replies` | Admin replies to a ticket | `ticket_id` (FK), `author_id` (FK admins), `body`, `email_sent` (honest delivery flag) |

---

## API Endpoints (19 Routers)

| Router | Prefix | Purpose |
|---|---|---|
| `auth` | `/auth` | Register, login, logout, refresh, me, change-password, change-username, role, security-status |
| `rates` | `/rates` | Live rates, historical rates, commodity details |
| `profit` | `/profit` | Analyse batch, history, trends, get/delete analysis |
| `traders` | `/traders` | Trader directory, bids CRUD, expressions, location update |
| `calendar` | `/calendar` | Transaction log CRUD, dashboard aggregations |
| `admin` | `/admin` | Admin dashboard stats; sub-routers under `routers/admin/` (users, support, reports, listings, …) |
| `help` | `/help` | Widget tickets: `POST /help/submit` (5/h per IP **and** per email), `POST /help/threads/unlock` (TOTP gate, generic refusal), `GET /help/threads` (session-bound) |
| `reviews` | `/reviews` | App rating: `POST /reviews` (upsert, 5/h per user), `GET /reviews/me`, `GET /reviews/summary` (reviews.read) |
| `contact` | `/contact` | Contact form submissions |
| `marketplace` | `/marketplace` | Marketplace listings (`GET /listings`, `GET /product/{id}`) |
| `activity` | `/activity` | Activity feed |
| `analytics` | `/analytics` | Analytics endpoints |
| `users` | `/users` | User profile, settings, privacy, 2FA, account deactivation/deletion |
| `notifications` | `/notifications` | Notification CRUD, preferences |
| `chat` | `/chat` | Messages, conversations |
| `geo` | `/geo` | Geo-based trader search (PostGIS) |
| `settings` | `/settings` | App settings |
| `upload` | `/upload` | File uploads (static `/uploads/` mount) |
| `scraper_health` | `/admin` | Scraper health monitoring |
| ~~`payments`~~ | — | **REMOVED** (PAYMENT_GATE_REMOVED) |

---

## Auth System

### Flow
1. **Register** → bcrypt hash, no tokens returned (just `user_id` + `role`)
2. **Login** → Returns `access_token` (30 min) + `refresh_token` (7 days) in response body AND as HttpOnly cookies
3. **Refresh** → Reads `refresh_token` from cookie, validates `type=refresh` claim, issues new pair
4. **Me** → Reads `access_token` from cookie or Bearer header, validates `type=access`, returns user profile

### Token Details
- Algorithm: HS256
- Claims: `sub` (user UUID), `role`, `type` (`access`|`refresh`), `exp`
- Secret: `JWT_SECRET_KEY` env var. **Must** be set in non-debug mode or app crashes at startup.

### Cookie Behavior
- `access_token`: HttpOnly, secure (non-debug), SameSite=Lax, 30 min
- `refresh_token`: HttpOnly, secure (non-debug), SameSite=Lax, 7 days
- **F-03: the backend sets the cookies and the browser applies them. The frontend never mirrors a token into `document.cookie`** — a script-readable copy of the access token is an XSS payload. `lib/auth.tsx` only clears the cookies on logout.
- The `access_token` cookie is issued **without a `Domain` attribute**, so the browser scopes it to the exact host that received it. That is why the socket client must connect same-origin (see "Socket.IO goes through the proxy" below) — a cross-origin socket carries no cookie and is refused.

### Role-Based Access
- `get_current_user()` → dependency for authenticated routes
- `require_role("farmer")` or `require_role("farmer", "trader")` → role guard
- Frontend `proxy.ts` middleware redirects unauthenticated users from protected paths

### Cooldowns
- Password change: 24h cooldown
- Username change: 24h cooldown

---

## Known Gotchas

1. **Rate limiter is in-memory.** `_attempts` dict resets on server restart. `TEST_MODE=1` bypasses it (required for tests).

2. **Profit analysis must stay in sync.** `frontend/lib/profitAnalysis.ts` and `backend/app/services/profit_analysis.py` are independent implementations of the same logic. Changing one without the other breaks consistency.

3. **Never mirror tokens into `document.cookie` (F-03).** The backend sets
   the HttpOnly cookies and the browser applies them. The old workaround —
   "Next.js rewrites don't forward `Set-Cookie`, so the frontend writes the
   cookies itself" — was a false premise that left the access token readable
   by any script on the page. `document.cookie` is only ever used to *clear*
   the cookies on logout.

4. **`total_revenue` is a computed column** on `transaction_logs`. Never write to it directly — it's `Computed("qty_kg * price_per_kg")`.

5. **PostGIS Geography type** uses `srid=4326` (WGS84). Geo queries use `ST_DWithin` via geoalchemy2.

6. **Scrapers run at 06:00/18:00 IST** via APScheduler cron. A startup scrape also runs. Hourly health check monitors scraper status. Circuit breaker prevents cascading failures (5 failures → open, 300s reset). Failures are logged to `scrape_error_logs` (90-day retention).

7. **Redis is optional.** `get_redis()` returns `None` if unavailable. Code must handle `None` gracefully. Cache key `live_rates` is cleared after each scrape.

8. **Socket.IO wraps FastAPI.** The `app` object in `main.py` is `socketio.ASGIApp(sio, other_asgi_app=_fastapi_app)`. Both HTTP and WebSocket routes work through this.

9. **`UserUsageLog` and `SubscriptionEvent` models removed** but reinstatement comments remain. Don't reference these tables unless reinstateing payments.

10. **JWT secret validation at startup.** If `JWT_SECRET_KEY` is empty/default in non-debug mode, the app raises `RuntimeError` immediately.

11. **Supabase is DB-host-only.** Do not import or use Supabase client libraries for auth. Auth is fully custom.

12. **`statement_cache_size=0`** is set in `connect_args` to work around asyncpg + pgbouncer issues.

13. **Alembic migrations** — `Base.metadata.create_all` removed from lifespan. Startup NEVER runs migrations automatically; `backend/app/main.py` only migrates when `RUN_MIGRATIONS_ON_STARTUP=1/true/yes/on` is explicitly set (intended for disposable dev/test containers). Production deploys run migrations via the CI/CD migration step (`docker compose run --rm backend alembic upgrade head`, run BEFORE `up -d`).

14. **Chat UX** — Messages are optimistically inserted before server confirmation. Status transitions: `sending` (no server ID) → `sent` (server ID assigned) → `read` (recipient viewed). Typing indicators timeout after 1.5s.

15. **Scraper health** — `GET /admin/scraper-health` returns per-scraper health (circuit state, consecutive failures, last success). Stale data detected after 24h.

16. **Never render a bid's internal UUID.** `TraderBid.id` is server-side only. `GET /marketplace/listings[].id` and `/marketplace/product/{ref}` return `public_id`; every bid endpoint accepts either form via `app/services/bid_identity.py`. If you add a route that puts a bid in a URL, use `public_id`. `frontend/lib/pageLabels.ts` returns `""` for any identifier-shaped path segment so a breadcrumb can never print one.

17. **`prefers-reduced-motion` silently disables lottie autoplay.** `lottie-react@3.1.2` computes `autoplay && !matchMedia("(prefers-reduced-motion: reduce)").matches` inside `useLottieAnimation.js`. On a machine with reduced motion — including Windows with animations off — passing `autoplay` draws frame 0 and nothing else. `LeafLoader` therefore uses `autoplay={false}` and calls `play()` from `subscriptions.ready`.

18. **Green text needs the theme-aware class.** `--brand-500` `#22c55e` is 8.7:1 on the dark canvas but 1.9:1 on white. Use `text-brand-text` (bound to `--brand-text-hsl`, which flips to green-700 in `.light`). `text-brand-400` and `text-brand-500` are not safe substitutes on light surfaces.

19. **Startup Alembic auto-upgrade removed (2026-10-26).** The DEBUG-gated `alembic upgrade head` in `main.py` could apply a pending migration to whatever `DATABASE_URL` was configured the moment a dev server started. It is replaced by an explicit `RUN_MIGRATIONS_ON_STARTUP` opt-in (default off, invalid values fail startup, failures stop the process). DEBUG no longer influences schema changes.

20. **Never traverse lazy ORM relationships in async handlers.** `list(...).replies` inside an endpoint raises `sqlalchemy.exc.MissingGreenlet` (500) because the relationship's lazy IO runs outside the async greenlet. Query child tables explicitly instead — the reports router (notes) and both help routers (replies) do this. Applies to any future 1:N relationship added to the models.

21. **`lib/api.ts` `SESSION_ENDPOINTS` is a contract.** Any 401 from an endpoint NOT in that set triggers token-refresh + a global `auth-expired` dispatch + `SESSION_EXPIRED`. Endpoints where 401 is a legitimate *answer* rather than a stale token (widget unlock is the first) must be listed there, or their error message gets swallowed by the auth machinery.

22. **Runtime URLs are locale-less.** `proxy.ts` uses `localePrefix: "as-needed"` with only `en`, so `usePathname()` returns `/marketplace`, `/admin/support`, `/` — no `/en` prefix. Strip locale segments only when they are a real locale (`lib/localePath.ts` `stripLocale`); the old "first segment ≤ 5 chars" heuristic unwraps `/admin/support` → `/support`. `HelpWidget` shipped with that bug; `AppShell` carried the same one and was fixed in task 57 — both now use `lib/localePath.ts`.

23. **`uvicorn --reload` restarts are unreliable here.** The Windows watcher can print "Reloading..." and never restart the child, so edits don't take effect even though the log says they did. When iterating on backend code, run without `--reload` and restart manually; verify what's actually served via `openapi.json` path checks.

24. **A missing identifier is a 404 waiting to happen.** A response that omits the id the client needs leaves every request it builds as `/bids/undefined` → `404 BID_NOT_FOUND`. The backend accepts both the public and the internal id on the request side, so the *response* is where the contract has to hold. When you add a field to a response, check what the client does with it — a field nobody reads is fine, a field the client depends on and does not receive is not.

25. **The frontend runs on vinext, not `next dev`.** `next.config.mjs` is still the authoritative app config, but the artifact is a Vite build published to a Cloudflare Worker (`npm run build:vinext`, `npm run deploy:vinext`). `output: "standalone"` must stay off outside Docker builds (`DOCKER_BUILD=1`) — when `next build` also produced `.next/standalone`, it broke the Worker build's finalize step. `vite.config.ts` must not pass a `nextConfig` into vinext.

---

## Environment Variables

### Backend (`backend/.env`)
```
DATABASE_URL=postgresql+asyncpg://spicikles:spicikles_pass@localhost:5432/spicikles
REDIS_URL=redis://localhost:6379/0
JWT_SECRET_KEY=<256-bit hex>
JWT_algorithm=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
SENDGRID_API_KEY=
ALERT_EMAIL_FROM=alerts@spicikles.com
ALERT_EMAIL_TO=admin@spicikles.com
FRONTEND_URL=http://localhost:3000
CORS_ORIGINS=http://localhost:3000
APP_NAME=Spicikles
DEBUG=false
OPENROUTER_API_KEY=
TRANSPORT_BASE_RATE_PER_KM=8
UPLOAD_DIR=uploads
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
TEST_MODE=1  # Required for pytest
```

### Frontend (`frontend/.env.local`)
```
NEXT_PUBLIC_API_URL=https://spicikles.onrender.com
NEXT_PUBLIC_SUPABASE_URL=https://awnxuozplkeiwbcwstsc.supabase.co
```

> `NEXT_PUBLIC_API_URL` is optional: `frontend/lib/backend-origin.js` already
> holds the production origin, and that default is what a build with no `.env`
> file must resolve to. `NEXT_PUBLIC_SUPABASE_URL` is likewise optional, with
> the same project as the default.
>
> The project id matters: an earlier Supabase project
> (`tosvyitvlewkwzbueuqs.supabase.co`) did not resolve, and it was the
> documented default in three places — copying it into a deployment is what
> made image uploads fail with an unreadable 500.

---

## File Structure

```
i-spice/
├── backend/
│   ├── app/
│   │   ├── core/           # config, auth, database, deps, rate_limiter, redis, permissions
│   │   ├── middleware/      # token_guard, emergency_gate, exceptions
│   │   ├── models/          # SQLAlchemy models (all in __init__.py, incl. HelpTicket/HelpReply/AppReview)
│   │   ├── routers/         # 19 API routers (incl. scraper_health, help, reviews) + routers/admin/ sub-routers (incl. support.py)
│   │   ├── schemas/         # Pydantic request/response models
│   │   ├── scrapers/        # SpicesBoard, IPSTA, turmeric, nutmeg + scheduler
│   │   ├── services/        # profit_analysis, ai_service, geo, notification, scraper, socket, totp, email
│   │   └── main.py          # FastAPI app + Socket.IO wrapper
│   ├── alembic/             # Alembic migrations (async env; help desk = e8f9b2c4a6d7, app reviews = b2c3d4e5f6a7)
│   ├── alembic.ini          # Alembic config
│   ├── infrastructure/
│   │   └── migrations/      # Raw SQL migrations (RLS etc.), applied via scripts/apply_rls.py
│   ├── tests/               # pytest tests (320 collected; help desk in tests/test_help.py, reviews in tests/test_reviews.py)
│   ├── conftest.py          # Test fixtures (farmer_user, trader_user, client) + the live-DB safety guard
│   ├── requirements.txt
│   ├── Dockerfile           # What Render builds (root directory: backend/)
│   └── venv/                # backend\venv\Scripts\activate.ps1 (Python 3.11)
├── frontend/
│   ├── app/
│   │   ├── [locale]/        # i18n routes: (admin), (auth), (farmer), (trader), marketplace, admin/support/{list,detail}, etc.
│   │   ├── globals.css      # Full theme: dark/light, CSS variables, component classes, help-widget-rise keyframes
│   │   └── layout.tsx       # Root layout
│   ├── components/
│   │   ├── chat/            # ChatThread, ChatInbox, OnlineIndicator (typing, online, read receipts)
│   │   ├── ui/              # Radix-based primitives
│   │   ├── admin/           # AdminSectionNav, CommandPalette, primitives, charts, dialogs, filters
│   │   ├── HelpWidget.tsx   # Floating help FAB + panel (chips, branched success, 2FA unlock, threads)
│   │   └── layout/          # AppShell, Sidebar, ClientLayout, etc.
│   ├── lib/
│   │   ├── api.ts           # fetch wrapper with refresh dedup, offline detection, 10s timeout, SESSION_ENDPOINTS
│   │   ├── admin.ts         # adminApi: typed admin endpoints incl. support inbox + app reviews summary
│   │   ├── auth.tsx         # AuthContext provider
│   │   ├── backend-origin.js  # THE backend origin — one source of truth for the rewrites, the CSP and the build guard
│   │   ├── chat.ts          # Chat API helpers — they REJECT on failure (never return an empty list)
│   │   ├── profitAnalysis.ts # MUST sync with backend profit_analysis.py
│   │   ├── socket.ts        # Socket.IO client — same-origin through /api/socket.io, polling first
│   │   └── types.ts         # Shared TypeScript types
│   ├── proxy.ts             # Next/vinext middleware (i18n + auth guard)
│   ├── vite.config.ts       # vinext + Cloudflare plugin + the backend-origin build guard
│   ├── wrangler.json        # Worker name + runtime vars
│   ├── scripts/assert-build-origin.mjs  # Build-time guard: refuses a build that points at the wrong backend
│   ├── __tests__/           # Vitest unit tests (152 tests / 24 files)
│   ├── e2e/                 # Playwright tests (~40 tests)
│   │   ├── auth.spec.ts
│   │   ├── marketplace.spec.ts
│   │   ├── chat.spec.ts
│   │   ├── settings.spec.ts
│   │   └── fixtures/auth.ts
│   ├── DEPLOYMENT.md        # How the Worker is built and deployed
│   ├── CLOUDFLARE_SETUP.md  # Cloudflare account, resources, redeploy
│   └── vitest.config.ts
├── infra/
│   └── keepalive-worker/    # The Worker that keeps the backend awake
├── .github/workflows/
│   └── ci.yml               # lint, backend-tests, frontend-tests, frontend-build (backend-origin guard)
├── docs/                    # Documentation
├── render-manual-deployment-guide.md  # Exact Render settings for the backend
├── start_servers.ps1        # Dev startup script
└── profit analyser.cpp      # Reference implementation (legacy)
```

---

## Common Patterns

### Backend Router Pattern
```python
router = APIRouter(prefix="/profit", tags=["profit"])

@router.post("/analyse", response_model=ProfitAnalyseResponse, status_code=201)
async def analyse_batch(
    body: ProfitAnalyseRequest,
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    # ... business logic ...
```

### Frontend API Call Pattern
```typescript
import { api } from "@/lib/api";
const data = await api.get<LiveRate[]>("/rates/live");
const result = await api.post<ProfitResult>("/profit/analyse", requestBody);
```

### Schema Pattern (Pydantic)
- Request models: `*Request` suffix
- Response models: `*Response` suffix
- `model_validator(mode="before")` used to convert UUID/Decimal types for serialization
- `ConfigDict(from_attributes=True)` on all response models

### Assessment System (Profit Analyser)
Seven levels: `JACKPOT` > `EXCELLENT` > `GOOD` > `AVERAGE` > `BAD` > `WORST_DEAL` > `INVALID`
- Yield assessment: based on user-entered expected range
- Financial assessment: based on profit margin and break-even proximity
- Overall: combination of both axes (see `combine_overall()` in profit_analysis.py)

---

## Performance Notes

- **DB pool:** 10 connections + 20 overflow, pre_ping enabled
- **Scrapers:** Run in parallel via `asyncio.gather()`, each with circuit breaker + exponential backoff
- **Redis cache:** `live_rates` key cleared after each scrape (TTL-based if Redis available)
- **Rate limiter:** In-memory sliding window per key (not distributed)
- **Socket.IO:** Single ASGI app serves both HTTP and WebSocket
- **Frontend:** Next.js-compatible App Router, built by vinext (Vite) and served as a Cloudflare Worker
- **Chat UX:** Optimistic message insertion, typing indicators (1.5s timeout), read receipts (3 states)
- **Docker:** the backend image is multi-stage, non-root, with a healthcheck — it is what Render builds
- **CI/CD:** GitHub Actions for lint, test and build (deployment itself is not automated from CI)

---

## Security Notes

- Passwords: bcrypt hashed, min 8 chars, max 128
- JWT: HS256, 30 min access / 7 day refresh, HttpOnly + Secure cookies
- Rate limiting: 5 attempts per window on register/login (bypassed in TEST_MODE)
- Password/username change cooldown: 24 hours
- 2FA: TOTP via pyotp, 2 backup codes stored hashed, admin recovery flow
- File uploads: one storage layer (`app/services/image_storage.py`) — Supabase Storage when configured, the instance disk at `/uploads/` otherwise; served as static files
- CORS: configured via `CORS_ORIGINS` env var
- No secrets in code: JWT_SECRET_KEY validated at startup, warns in debug mode
- `PAYMENT_GATE_REMOVED`: All payment-related code has been stripped (Razorpay keys, webhook secrets, token system)
- Scraper resilience: Circuit breaker prevents cascading failures
- Help desk: anti-enumeration unlock (generic `SUPPORT_UNLOCK_FAILED` for unknown email / no-2FA / wrong code, timing-equalised), submit 5/h per IP **and** per email, unlock 5/5h per IP+email, reply bodies excluded from audit logs, `help_tickets`/`help_replies` behind force-RLS as server-only tables
- App reviews: bounded input (rating 1–5 CHECK, comment ≤1000), one row per account (unique `user_id`), writes rate-limited 5/h per user, `app_reviews` behind force-RLS as a server-only table, aggregate reads gated on the `reviews.read` permission
- Docker: Non-root user, resource limits, healthchecks
- CI/CD: Automated lint, test, build on PR/push

---

## External Services Audit

| Service | Purpose | Paid? | Key Required? | Fallback |
|---------|---------|-------|---------------|----------|
| **Supabase** | PostgreSQL database | Free tier (500MB) | Yes (`DATABASE_URL`) | N/A — required |
| **Redis** | Caching layer | Self-hosted (free) | Optional | Disabled gracefully — app continues |
| **SendGrid** | Email alerts (scrape failures, 2FA recovery) and support reply copies | Free tier (100/day) | Optional (`SENDGRID_API_KEY`) | Skipped if empty — logged; help replies stay widget-only and are flagged `stored only` |
| **OpenRouter** | AI commodity insights | Free model (`ling-3.0-flash:free`) | Optional (`OPENROUTER_API_KEY`) | Skipped if empty — no AI insights |
| **Nominatim (OSM)** | Geocoding (trader location search) | Free (rate-limited) | No | 10s timeout, graceful failure |
| **Spices Board India** | Scraper (cardamom prices) | Free (public website) | No | Circuit breaker, fallback to indicative |
| **CommodityMarketLive** | Scraper (pepper, turmeric) | Free (public website) | No | Circuit breaker, fallback to indicative |
| **KisanDeals** | Scraper (nutmeg prices) | Free (public website) | No | Circuit breaker, fallback to indicative |

### Verdict

**No paid APIs by accident.** Everything is either free tier, free model, free public data, or self-hosted.

### Scale Triggers (when free tiers hit limits)

| Service | Free Limit | Hit At | Action |
|---------|-----------|--------|--------|
| Supabase | 500MB DB, 1GB bandwidth | ~1000 active users | Upgrade or migrate |
| SendGrid | 100 emails/day | ~50 scrape failures/day | Upgrade plan |
| OpenRouter | Free model rate limits | High AI query volume | Switch model or add credits |
| Nominatim | 1 req/sec (polite policy) | Heavy geo queries | Self-host or cache |

### Removed Paid Services

- **Razorpay** — Payment gateway removed on 2026-07-24. All features free. `PAYMENT_GATE_REMOVED` markers in code.
- **Mapbox** — Not used. Frontend uses OpenStreetMap/Leaflet (free).
