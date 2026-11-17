# Spicikles (Spicikles) — Project Rules

Full-stack spice trading platform. Backend on `:8000`, Frontend on `:6174`.

---

## Code Style

- **Comments are for *why*, not *what*.** Explain a non-obvious constraint, a
  decision that was forced by a past bug, or a trap a future reader would
  fall into — with the reason and, where useful, the failure it prevents.
  Restating the code is noise. This codebase uses that convention heavily
  (the `F-xx` rule markers) and it is expected in new code too.
- **No docstrings** in production code. Exceptions: data models with complex business logic (see `ProfitAnalysis` in `app/models/__init__.py`).
- **No inline `# type: ignore`** unless unavoidable — fix the type error instead.
- Python: 4-space indent, no trailing commas required, f-strings over `.format()`.
- TypeScript: 2-space indent, semicolons, double quotes for strings.
- Follow existing patterns. When in doubt, mimic the nearest sibling file.

---

## Project Structure

### Backend (`backend/`)

```
backend/
  app/
    core/         # config, auth, database, deps, rate_limiter, redis
    middleware/    # token_guard (currently disabled — PAYMENT_GATE_REMOVED)
    models/       # SQLAlchemy models (all in __init__.py)
    routers/      # FastAPI route modules
    schemas/      # Pydantic request/response models (all in __init__.py)
    scrapers/     # Web scrapers + scheduler
    services/     # Business logic (profit_analysis, socket_service, etc.)
    main.py       # FastAPI app + Socket.IO wrapper
  tests/          # pytest async tests (live against localhost:8000)
  conftest.py     # Shared fixtures (client, farmer_user, trader_user)
  requirements.txt
```

### Frontend (`frontend/`)

```
frontend/
  app/
    [locale]/     # i18n routes (next-intl)
      (auth)/     # Login/register pages
      (farmer)/   # Farmer dashboard routes
      (trader)/   # Trader dashboard routes
      (admin)/    # Admin routes
  components/     # Reusable UI components
  hooks/          # Custom React hooks
  lib/            # Core utilities (api.ts, auth.tsx, types.ts, sanitize.ts, socket.ts,
                  #  backend-origin.js = the one place the backend origin is named)
  services/       # API service functions
  types/          # TypeScript type definitions
  utils/          # Helper utilities
  __tests__/      # Vitest unit tests
  e2e/            # Playwright end-to-end tests
  messages/       # i18n translation files
  public/         # Static assets
```

---

## Authentication Rules

### JWT Token System

- **Access token**: 30-minute expiry, contains `sub` (user ID), `role`, `type: "access"`.
- **Refresh token**: 7-day expiry, contains `sub`, `type: "refresh"`.
- Algorithm: HS256. Secret from `JWT_SECRET_KEY` env var.
- Tokens set as **HttpOnly cookies** (`access_token`, `refresh_token`).
- **Never mirror a token into `document.cookie` (F-03).** The backend sets
  the HttpOnly cookies and the browser applies them. A script-readable copy of
  the access token is an XSS payload, not a convenience. `lib/auth.tsx` only
  ever *clears* the cookies on logout.

### Bid Identity (F-32)

- A bid has two ids: the internal UUID `id` (**server only**) and a 16-char
  `public_id`.
- **Only `public_id` may appear in a URL, in a browser-facing response or on
  a rendered page.** `backend/app/services/bid_identity.py` accepts either
  form on the request side, so addressing a bid by `id` works — but a
  response that omits `public_id` leaves the client with no usable identifier
  at all, and every request it then builds from that is a 404
  (`/bids/undefined`).
- When a response joins two tables, carry the **public** reference across the
  join (e.g. `bid_public_id` on a `BidExpression`). Joining on the internal
  UUID on one side and the public reference on the other can never match.

### User Roles

- `farmer` — default for registration
- `trader` — auto-creates `Trader` profile on register
- `admin` — cannot change role via API

### Dependency Injection

- `get_current_user` — extracts token from cookie or Bearer header, validates, returns `User`.
- `require_role(*roles)` — wraps `get_current_user`, raises 403 if role mismatch.

### Password Rules

- Minimum 8 characters, max 128.
- Hashed with bcrypt.
- 24-hour cool-off between password changes.
- 24-hour cool-off between username changes.

### Rate Limiting

- In-memory sliding window per IP/endpoint.
- `TEST_MODE=1` env var **bypasses all rate limits** — use in tests only.
- Register: 5 attempts / 18000s window. Login: 5 attempts / 18000s window.
- Help submit: 5/hour per IP **and** per contact email. Help thread unlock: 5 attempts / 5 hours per IP+email.
- Returns HTTP 429 with `Retry-After` header. The limiter resets on server restart — restarting the dev backend clears lockouts and budgets.
- Invalid request bodies fail 422 **before** the limiter and never consume budget.

---

## Security Rules

### Never Expose

- `JWT_SECRET_KEY`, `SENDGRID_API_KEY`, `SUPABASE_SERVICE_KEY`, `OPENROUTER_API_KEY` — never in responses, logs, or error messages.
- Never commit `.env` files. `.env` is gitignored.
- Never log full error tracebacks containing user data in production.

### CSP Headers (enforced in `next.config.mjs`)

```
default-src 'self'
script-src 'self' 'unsafe-eval' 'unsafe-inline'
style-src 'self' 'unsafe-inline'
img-src 'self' data: blob: https:
font-src 'self' data: https://fonts.gstatic.com
connect-src 'self' <backendUrl> <wsUrl> <supabaseHost> <supabaseWs>
frame-ancestors 'none'
form-action 'self'
base-uri 'self'
```

Additional security headers:
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`

### XSS Prevention

- Use `sanitize()` from `lib/sanitize.ts` when rendering user-supplied strings in JSX.
- Use `sanitizeUrl()` for user-supplied URLs — only allows `https://`, `data:`, and `/` paths.
- Never use `dangerouslySetInnerHTML` with unsanitized content.

### Input Validation

- All API inputs validated via Pydantic v2 models with `Field()` constraints.
- SQL injection prevented by SQLAlchemy ORM (parameterized queries).
- UUIDs validated as `UUID(as_uuid=True)` in models.

### Two-Factor Authentication (2FA)

- TOTP-based via `pyotp`. Issuer: `"Spicikles"`.
- Setup flow: `POST /settings/2fa/setup` → returns `secret`, `qr_uri`, 2 `backup_codes`.
- Verify flow: `POST /settings/2fa/verify` with 6-digit TOTP code OR 8-char backup code.
- Login enforcement: `POST /auth/login` returns `requires_2fa: true` + temp token when 2FA is enabled.
- 2FA completion: `POST /auth/login/2fa` with temp token + TOTP/backup code → returns full tokens.
- Backup codes: single-use, SHA-256 hashed, stored in `totp_backup_codes`. Each code is 8-char hex.
- Recovery request: `POST /auth/2fa/recovery-request` → emails admin. Admin sends 6-digit code (24h expiry).
- Recovery verify: `POST /auth/2fa/recovery-verify` → disables 2FA, returns tokens.
- Admin endpoint: `POST /admin/send-recovery-code` → generates 6-digit code, emails user.
- Recovery codes stored in `recovery_requests` table with `expires_at` and `used` flag.

---

## Testing Rules

### Backend (`pytest`)

- **Framework**: pytest + pytest-asyncio + httpx (async test client).
- **Run tests**: `cd backend; & .\venv\Scripts\activate.ps1; pytest`
  (a second, newer environment also exists at the repository root —
  `.venv\Scripts\python.exe`, Python 3.14 — with the same dependencies
  installed; both import the app. `backend\venv` is Python 3.11 and is the
  one the project's own instructions name.)
- Tests hit a **live server** at `http://localhost:8000` — start backend before running tests.
- **The live-DB safety guard is absolute.** The suite refuses to run unless
  `ALLOW_LIVE_DB_TESTS=1` **and** `TEST_DATABASE_URL` points at a database
  whose name contains `test`. Pointing the suite at production is a
  destructive mistake waiting to happen; the guard exists so it cannot be
  made by accident. See `backend/docs/MIGRATION_RUNBOOK.md`.
- Set `TEST_MODE=1` to bypass rate limits during tests.
- Fixtures in `backend/conftest.py`:
  - `client` — `httpx.AsyncClient` with `base_url=http://localhost:8000`.
  - `farmer_user` — registers + logs in a farmer, returns `{email, password, token, name}`.
  - `trader_user` — same for trader role.
  - `auth_headers(token)` — returns `{"Authorization": "Bearer <token>"}`.
- Use `pytest.skip("Rate limited")` when hitting 429 in fixtures.
- Each test generates unique emails via `uuid.uuid4().hex[:8]`.
- Mark async tests with `@pytest.mark.asyncio`.

### Frontend (`vitest`)

- **Framework**: Vitest + jsdom + React Testing Library.
- **Run tests**: `cd frontend; npm run test` (or `npm run test:watch`).
- Test files in `__tests__/**/*.test.{ts,tsx}`.
- Setup file: `__tests__/setup.ts`.
- Use `vi.stubGlobal("fetch", ...)` to mock fetch in API tests.
- Clean cookies in `beforeEach`, restore mocks in `afterEach`.

### E2E (`Playwright`)

- **Framework**: Playwright Test.
- **Run tests**: `cd frontend; npm run test:e2e`.
- Test files in `e2e/*.spec.ts`, fixtures in `e2e/fixtures/`.
- Base URL: `http://localhost:6174`.
- Browser: Chromium (headless).
- Screenshots captured only on failure.
- 45s timeout, 2 retries, HTML reporter.
- Trace captured on retry for debugging.

---

## Database Rules

- **Engine**: PostgreSQL via `asyncpg` (connection string: `postgresql+asyncpg://...`).
- **ORM**: SQLAlchemy 2.0 async with `DeclarativeBase`.
- **Alembic migrations** — schema managed via Alembic. Baseline stamped (`8d0af3ac3a79`). Dev mode auto-upgrades on startup.
- **Session management** (`get_db`):
  - Auto-commit on success, auto-rollback on exception.
  - `expire_on_commit=False` — access attributes after commit is safe.
  - `pool_size=10`, `max_overflow=20`, `pool_pre_ping=True`.
- **UUIDs**: All primary keys are `UUID(as_uuid=True)` with `default=uuid.uuid4`.
- **Timestamps**: `created_at` with `server_default=func.now()`, timezone-aware (`DateTime(timezone=True)`).
- **PostGIS**: `Geography(geometry_type="POINT", srid=4326)` for location data.
- **JSONB**: Used for flexible fields (`metadata`, `advanced_costs`, `per_type`, etc.).
- **Soft deletes**: Not used — all deletes are hard deletes with `ondelete="CASCADE"`.
- **All models** defined in `backend/app/models/__init__.py` (single file).
- **All schemas** defined in `backend/app/schemas/__init__.py` (single file).
- **Never traverse a lazy ORM relationship inside an async handler** — it raises `sqlalchemy.exc.MissingGreenlet` (lazy IO runs outside the greenlet). Query child tables explicitly, the way `routers/admin/reports.py` (notes) and both help routers (replies) do.
- **Server-only tables**: tables that must never be reached by a Supabase client (`help_tickets`, `help_replies`) get `REVOKE` + `FORCE ROW LEVEL SECURITY` with **no** permissive policy in `infrastructure/migrations/` (applied by `scripts/apply_rls.py`), so the ORM's service role is the only reader.

---

## API Conventions

### Route Structure

- Routers in `backend/app/routers/<feature>.py`.
- Prefix: `/auth`, `/rates`, `/marketplace`, etc.
- Tags: lowercase feature name (`["auth"]`, `["rates"]`).

### Request/Response Format

- All request bodies validated via Pydantic models.
- All responses return JSON.
- Error responses: `{"detail": "message", "code": "ERROR_CODE"}`.
- Validation errors (422): `{"detail": "field → subfield: message; ...", "code": "VALIDATION_ERROR"}`.
- HTTP errors (4xx/5xx): `{"detail": "message", "code": "HTTP_ERROR"}` or `{"detail": "message", "code": "INTERNAL_ERROR"}`.

### Auth Endpoints

- `POST /auth/register` — returns `{user_id, role}`.
- `POST /auth/login` — returns `{access_token, refresh_token, token_type}`.
- `POST /auth/logout` — clears cookies.
- `POST /auth/refresh` — reads refresh token from cookie, returns new tokens.
- `GET /auth/me` — returns current user profile.

### Protected Endpoints

- Use `Depends(get_current_user)` for authentication.
- Use `Depends(require_role("farmer"))` for role-based access.
- Use `Depends(require_role("farmer", "trader"))` for multi-role access.

### Admin Permissions

- Admin sub-routers gate on permissions (`support.read`, `support.manage`, …), not role strings — the `support_officer` role shows permission-scaled staffing is possible.
- Frontend admin nav/command-palette entries are filtered by the same permissions.

### 401-Native Endpoints (`SESSION_ENDPOINTS`)

- The `lib/api.ts` client auto-refreshes on any 401 and dispatches a global `auth-expired` — **except** for endpoints listed in `SESSION_ENDPOINTS`.
- If a public/pre-auth endpoint answers 401 as its **own verdict** (the help-widget unlock gates on a TOTP there), it must be added to that set, or its error message is replaced with `SESSION_EXPIRED` for users with no session at all.

### API Proxy

- Frontend proxies `/api/*` to the backend via rewrites in `next.config.mjs`.
- Frontend always calls `/api/<endpoint>`, never directly to `:8000`.
- **The backend origin has exactly one source of truth**:
  `frontend/lib/backend-origin.js` (`PRODUCTION_BACKEND_URL`). The rewrites,
  the CSP `connect-src`, `wrangler.json`, `cloudflare.config.ts` and the
  build guard all read it. A build without any `.env` file must still resolve
  to the **production** origin — a loopback origin produces a Worker whose
  every API call answers 403 (Cloudflare Error 1003).
- `npm run build:vinext` runs `scripts/assert-build-origin.mjs`, which fails
  the build if the artifact's rewrite or CSP points anywhere else.

### Socket.IO

- The browser connects **same-origin through the proxy**:
  `io("/", { path: "/api/socket.io", transports: ["polling", "websocket"], withCredentials: true })`.
- **Never connect straight to the backend host.** The `access_token` cookie
  is host-scoped (no `Domain` attribute), so a cross-origin socket carries no
  cookie and the backend refuses it with `44 {"message":"Authentication required"}`.
- **Polling first.** The WebSocket upgrade does not survive the proxy — the
  upgrade headers are not relayed and the backend answers the upgrade with
  400. Listing `polling` first establishes an authenticated session over
  long-polling; a failed upgrade leaves that connection working.
- There are no conversation rooms: every event is scoped to the participants'
  `user:{id}` rooms, which is what keeps a conversation private without a
  join protocol.

### Failures Are Visible

- A failed request must render an **error state with a retry**, never the
  empty state. "No conversations yet" and "No messages yet" claim that
  nobody has written anything; when they are also what a 404, a timeout or a
  rejection renders, they lie.
- The API helpers must therefore **reject** on failure. A helper that catches
  its own errors and returns `[]` turns every server-side problem into a
  silent empty list.
- The same rule applies per panel: one failing endpoint must not blank a
  page whose other sections loaded fine.

---

## Frontend Conventions

### Tech Stack

- **Framework**: Next.js 16 (App Router) — built and served by **vinext**
  (Vite) on a Cloudflare Worker. `next.config.mjs` remains the authoritative
  app config; `vite.config.ts` must not pass a `nextConfig` into vinext
  (that causes config drift).
- **React**: v19.
- **Styling**: Tailwind CSS + Radix UI primitives + class-variance-authority + tailwind-merge + clsx.
- **i18n**: next-intl with `[locale]` dynamic route segment.
- **State**: React hooks + context (no Redux).
- **Charts**: Recharts v3.
- **Maps**: Leaflet + react-leaflet.
- **Real-time**: Socket.IO client (same-origin through the `/api` proxy).
- **Notifications**: Sonner (toast).

### Component Patterns

- Use Radix UI primitives for accessible components (Dialog, DropdownMenu, Select, etc.).
- Use `cn()` from `lib/utils.ts` for conditional class merging.
- Server Components by default — add `"use client"` only when needed (hooks, event handlers, browser APIs).

### API Client

- `lib/api.ts` — wraps `fetch` with auto-refresh on 401, offline detection, rate limit handling.
- Always use `api.get/post/put/patch/delete` — never raw `fetch` for API calls.
- Credentials: `include` (sends cookies cross-origin).
- 401 triggers automatic refresh token rotation, then retries — **except** for endpoints in `SESSION_ENDPOINTS`, where the 401 is the endpoint's own answer (see API Conventions).
- Dispatches `CustomEvent("auth-expired")` on terminal auth failure.
- Every request has a **10 s timeout** (`AbortSignal.timeout`, combined with any caller signal), so a request that never resolves cannot leave a panel spinning forever.
- A helper must **reject** on failure, not return an empty list. Callers render an error state with a retry; the empty state means "there is genuinely nothing here".

### File Naming

- Components: `PascalCase.tsx` (e.g., `BottomNav.tsx`).
- Hooks: `camelCase.ts` with `use` prefix (e.g., `useAnimatedCounter.ts`).
- Utils/libs: `camelCase.ts` (e.g., `sanitize.ts`).
- Route directories: lowercase, kebab-case (`(farmer)/`, `(trader)/`).

---

## Deployment Rules

### Backend

- Start: `cd backend; & .\venv\Scripts\activate.ps1; python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
- Venv path: `backend\venv\Scripts\activate.ps1` (NOT `.venv`).
- `--reload` caveat on Windows: the watcher can log "Reloading..." yet never restart the child, so edits don't take effect. When iterating on backend code, run **without** `--reload` and restart manually (this also clears the in-memory rate limiter).
- Database tables auto-created on startup via Alembic migrations.
- Redis is optional — degrades gracefully when unavailable.
- Uploads stored in `uploads/` directory (static files served at `/uploads`).

### Frontend

- Start: `cd frontend; npm run dev -- -p 6174`
- **Production build**: `cd frontend; npm run build:vinext` — a Vite
  (vinext) build that also runs the backend-origin guard. `npm run build`
  (plain `next build`) is not what is deployed.
- **Production deploy**: `cd frontend; npm run deploy:vinext` — publishes the
  Cloudflare Worker. Run it with `NEXT_PUBLIC_API_URL` set to
  `https://spicikles.onrender.com` (the value is also the code-level
  default; the env var is belt and braces).
- Deploy from a **clean tree** when other work is in flight, so an unfinished
  refactor is never published.
- Standalone output mode (`output: "standalone"`) is enabled **only** for
  Docker builds (`DOCKER_BUILD=1`) and must stay off everywhere else — when
  the plain `next build` also produced `.next/standalone`, it broke the
  Worker build's finalize step.
- Dev indicators disabled (`devIndicators: false`).
- Authoritative guides: `frontend/DEPLOYMENT.md`, `frontend/CLOUDFLARE_SETUP.md`.

### Backend deployment

- Production is a **Render** web service (Docker runtime, root directory
  `backend/`). It auto-deploys on a push to `main`, or from the dashboard's
  Manual Deploy. `render-manual-deployment-guide.md` has the exact settings.

### Docker

- Backend Dockerfile: multi-stage build, non-root user (`appuser`), healthcheck, 2 workers. This is what Render builds.
- **There are no Docker Compose files in the repository.** If you add one, it is a local convenience, not the production topology.
- `.dockerignore` excludes dev files (node_modules, venv, __pycache__, .git).

### CI/CD

- GitHub Actions on PR/push to main: `lint` (ruff + eslint), `backend-tests`,
  `frontend-tests`, `frontend-build` (with the backend-origin guard).
- The backend tests run against a **disposable** Postgres (PostGIS image)
  and Redis in CI, with `ALLOW_LIVE_DB_TESTS=1`.
- **There is no `deploy.yml`.** Deployment is not automated from CI.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | Yes | `postgresql+asyncpg://spicikles:spicikles_pass@localhost:5432/spicikles` | PostgreSQL connection string |
| `JWT_SECRET_KEY` | Yes | — | 256-bit hex string for JWT signing |
| `REDIS_URL` | No | `redis://localhost:6379/0` | Redis for caching |
| `SENDGRID_API_KEY` | No | `""` | Email alerts |
| `OPENROUTER_API_KEY` | No | `""` | AI features |
| `SUPABASE_URL` | No | `""` | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | No | `""` | Supabase service role key |
| `DEBUG` | No | `False` | Enables debug mode |
| `TEST_MODE` | No | — | Set to `"1"` to bypass rate limits |

### Frontend (`frontend/.env.local`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | No | `https://spicikles.onrender.com` | Backend URL for API proxy |
| `NEXT_PUBLIC_SUPABASE_URL` | No | `https://awnxuozplkeiwbcwstsc.supabase.co` | Supabase URL for CSP/connect-src |

---

## PAYMENT_GATE_REMOVED

Payment/token gating was removed on 2026-07-24. All features are currently free. Removal points are marked with `# PAYMENT_GATE_REMOVED` comments throughout the codebase. To reinstate payments, follow the restoration instructions in `backend/app/middleware/token_guard.py` and `backend/app/core/config.py`.
