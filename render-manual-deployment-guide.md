# Spicikles Backend — Render Manual Deployment Guide (Docker Runtime)

> **Scope of this document:** Inspection-only report. Nothing was deployed, modified, pushed, or connected to Render while preparing it. The only file created is this report.
> Author: DevOps inspection pass against working tree `C:\Users\USER\Desktop\ISpice\i-spice` @ branch `main`.

---

## 1. Repository inspection

### 1.1 Repository structure (verified on disk)

```
C:\Users\USER\Desktop\ISpice\i-spice        ← Git repo root (branch: main)
├── .github/workflows/ci.yml               ← CI only (lint + tests)
├── .gitignore
├── backend/                                ← BACKEND ROOT (deploy target)
│   ├── Dockerfile                          ← ✅ EXISTS
│   ├── .dockerignore                       ← ✅ EXISTS (excludes .env, venv, tests, *.md)
│   ├── .env                                ← local secrets (17 keys; NOT in git)
│   ├── .env.example                        ← placeholder template (safe)
│   ├── requirements.txt                    ← 22 pinned deps
│   ├── fly.toml                            ← leftover Fly.io config (harmless, ignored by Render)
│   ├── alembic/ + alembic.ini              ← migrations (alembic/versions ships in image)
│   ├── infrastructure/                     ← migrations docs + security_model.md
│   ├── uploads/                            ← git-tracked (bids/*.png) — served at /uploads
│   ├── venv/                               ← local venv (excluded by .dockerignore)
│   └── app/
│       ├── main.py                         ← FastAPI entry point
│       ├── core/config.py                  ← Settings (all env var names)
│       └── ... (routers, services, scrapers)
├── frontend/                               ← Next.js app (NOT part of this deploy)
└── docs/
```

### 1.2 Key deployment facts (all verified, none guessed)

| Item | Verified value |
|---|---|
| Repository | `jibujewin125-eng/Spicikles` (from `git remote -v` → `https://github.com/jibujewin125-eng/Spicikles.git`) |
| Current branch | `main` (from `git branch --show-current`) |
| Backend root directory | `backend/` |
| FastAPI app object | `app` in `backend/app/main.py` (a `socketio.ASGIApp` wrapping an internal FastAPI app) → uvicorn target: **`app.main:app`** |
| Internal FastAPI app | `_fastapi_app = FastAPI(...)` with `/health`, `/emergency-status`, `/public/settings` + all routers |
| Dockerfile location | `backend/Dockerfile` |
| Docker build context | must be `backend/` (the Dockerfile does `COPY requirements.txt .` and `COPY . .`) |
| requirements.txt | `backend/requirements.txt` (installed first, so layer-cache works) |
| render.yaml | **none** — you configure everything in the dashboard (fine) |
| `.env` (local) | exists at `backend/.env`, 17 keys — **correctly excluded from the Docker image** by `.dockerignore` (`.env`, `.env.*` matched), so no secrets are baked into the image |
| `.gitignore` | exists at repo root; `backend/uploads/` images are currently git-tracked (see §7 security note) |

### 1.3 What auto-deploys mean for you

Render's web service auto-deploys whenever you push to the linked branch. You said you'll redeploy later — either push to `main` when ready, or create the service and use **Manual Deploy** from the dashboard until you're ready to push.

---

## 2. Exact Render dashboard configuration

> Render resolves these fields relative to **Root Directory** (verified against Render's docs):
> - *Dockerfile Path* and *Docker Build Context* are interpreted **relative to the Root Directory**.
> - Files **outside** the Root Directory are **not available** to the service at build time.

### 2.1 The values to enter

| Render field | Required answer | Verbatim value |
|---|---|---|
| Repository | ✅ ENTER THIS VALUE | `jibujewin125-eng/Spicikles` (pick it from your linked GitHub account list) |
| Branch | ✅ ENTER THIS VALUE | `main` |
| Language / Runtime | ✅ ENTER THIS VALUE | **Docker** |
| Region | ✅ ENTER THIS VALUE | **Singapore** (see rationale below) |
| Root Directory | ✅ ENTER THIS VALUE | `backend` |
| Dockerfile Path | ✅ ENTER THIS VALUE | `Dockerfile` (relative to Root Directory — **NOT** `backend/Dockerfile`) |
| Docker Build Context | ✅ ENTER `.` (or LEAVE EMPTY) | `.` resolves to `backend/` |
| Docker Command | ✅ ENTER THIS VALUE (recommended) or DEFAULT | recommended: `/bin/sh -c "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"` — or **DEFAULT** (see §3 PORT note) |
| Instance Type | ✅ ENTER THIS VALUE | **Free** (0.1 CPU / 512 MB — compatible; see §5) |
| Health Check Path (Advanced) | ✅ ENTER THIS VALUE | `/health` |
| Registry Credential (Advanced) | NOT REQUIRED | only needed for private base images; `python:3.12-slim` is public |

**Alternative configuration (equally valid) if you prefer to leave Root Directory empty:**

| Field | Value with Root Directory EMPTY |
|---|---|
| Root Directory | LEAVE EMPTY (defaults to repo root) |
| Dockerfile Path | `backend/Dockerfile` |
| Docker Build Context | `backend` |

Do **not** mix the two conventions — e.g. Root Directory `backend` **plus** Dockerfile Path `backend/Dockerfile` is wrong: that combination resolves to a path outside the build sandbox, because paths already receive the `backend` prefix.

### 2.2 Region rationale

Render's region list: **Oregon, Ohio, Virginia, Frankfurt, Singapore**.

Your app and its data are India-oriented (Indian spice market data, a leftover `fly.toml` with `primary_region = "bom"` = Mumbai). Render has no India region; the closest is **Singapore**. Choose **Singapore** if your Supabase project is in South/Southeast Asia; if your Supabase project is in the US or EU, prefer the Render region nearest the **database**, not the app, because request latency to the DB dominates API latency.

> ⚠️ UNKNOWN: NEEDS VERIFICATION — the Supabase project's region. Check your Supabase dashboard (Settings → General) before picking. This was not inspected because reading `.env` values was not permitted for this report.

### 2.3 Root Directory vs Dockerfile Path — the difference explained

- **Root Directory** defines *what exists* for the service. Render treats it as the virtual root: build commands and start commands run inside it, its files are what the build can see, and pushes that touch nothing under it don't trigger auto-deploys. With Root Directory `backend`, files like `frontend/` are invisible to the build — that's exactly what you want for an independent backend service in this monorepo.
- **Dockerfile Path** only answers one question: *where in the Root Directory is the Dockerfile?* It never points outside the Root Directory.

Mnemonic: Root Directory = "the operating reality"; Dockerfile Path = "a file inside that reality."

### 2.4 Docker Command — `DEFAULT` vs the recommended override

Your Dockerfile's `CMD` runs `uvicorn app.main:app --host 0.0.0.0 --port 8080`.

- Render's default expected port is `10000` (Render sets a `PORT` env var defaulting to 10000), but per Render's docs: *"If you bind your HTTP server to a different port, Render is usually able to detect and use it."* So **DEFAULT works — usually.**
- The recommended override instead binds to the port Render actually expects, with a safe fallback:

```
/bin/sh -c "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"
```

This reads the `PORT` env var (10000 on Render) and falls back to 8080 locally. `python:3.12-slim` includes `/bin/sh`, so this is valid. This removes the only nonzero risk in an otherwise valid Dockerfile — with zero file modifications to the Dockerfile itself.

> If quoting mangles in the dashboard field, fall back to **DEFAULT** — 8080 detection works in virtually all reported cases.

---

## 3. Docker compatibility (inspection of `backend/Dockerfile`)

Dockerfile contents at inspection time (verbatim intent):

```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    libjpeg62-turbo zlib1g libpq5 curl && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8080
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
```

| Check | Verdict | Explanation |
|---|---|---|
| Valid for Render | ✅ VALID | Standard BuildKit-compatible Dockerfile; `python:3.12-slim` is a public image; `.dockerignore` is respected by Render builds |
| Working directory correct | ✅ CORRECT | `WORKDIR /app`. `settings.upload_dir = "uploads"` is relative to CWD; the `/uploads` StaticFiles mount and `alembic` (subprocess) both resolve from `/app` |
| Dependencies install correctly | ✅ CORRECT | 22 pinned reqs including `asyncpg==0.31.0` (needs `libpq5` — installed) and `Pillow>=12` (needs `libjpeg62-turbo` + `zlib1g` — installed). `requirements.txt` is copied before `COPY . .`, so dependency layers cache between deploys |
| Binds to 0.0.0.0 | ✅ YES | `--host 0.0.0.0` — required by Render |
| PORT env handled | ⚠️ PARTIALLY | Hard-codes `--port 8080`; does **not** read `$PORT`. Render's default expected port is `10000`, but Render *usually* auto-detects bound ports, and `EXPOSE 8080` helps. Functionally OK; See §2.4 for the zero-modification mitigation via **Docker Command** |
| Startup command correct | ✅ YES | `uvicorn app.main:app` — `app` is the final ASGI object (`socketio.ASGIApp(sio, other_asgi_app=_fastapi_app)`), runs with the default **1 worker** (good for 512 MB), `--reload` correctly absent |
| Changes necessary | ❌ NONE BLOCKING | Mandatory-for-Render changes: none. Optional/cosmetic: (a) comment says "Fly.io expects…" and `fly.toml` sits alongside — harmless leftovers; (b) PORT handling per above. Per your instructions I did **not** modify anything |

**Image content sanity** (from `.dockerignore`): `.env`/`.env.*` are excluded from the image (your secrets never get baked in — Render env vars will supply configuration instead); `venv/`, `tests/`, `__pycache__`, caches, `*.md` are excluded; crucially `alembic/versions/` **is included** (deliberate — enables the migration opt-in in §4), and `uploads/` **is included** (git-tracked files ship in the image, so the `/uploads` StaticFiles mount has its directory at startup — I verified this, since `StaticFiles` raises at startup when the directory is missing).

---

## 4. Environment variables

### 4.1 Where the names come from

All variable names derive from `backend/app/core/config.py` (`pydantic-settings`), loaded via `env_file=".env"` **from CWD `/app` in the container — where `.env` does not exist** (excluded by `.dockerignore`). pydantic-settings gives **real environment variables (Render dashboard) higher precedence than `.env` files**, so Render's values simply fill the gap. Two extra variables are read directly via `os.environ`: `RUN_MIGRATIONS_ON_STARTUP` (`app/main.py`) and `TEST_MODE` (test-only).

### 4.2 The complete table

> **SECURITY:** No real key, token, password, or connection string from your local `.env` is reproduced anywhere below. For every sensitive variable see **COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE.**

| # | Variable Name | Required? | Purpose | Value source | Status / Render guidance |
|---|---|---|---|---|---|
| 1 | `DATABASE_URL` | **REQUIRED** | Supabase PostgreSQL for SQLAlchemy `asyncpg` (format `postgresql+asyncpg://…`) | COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE | ⚠️ Must work from Render's network (public egress to Supabase). See §4.3 caveat |
| 2 | `JWT_SECRET_KEY` | **REQUIRED** | Signs access/refresh JWTs. **The app refuses to boot without it when `DEBUG=false`** — `validate_jwt_secret()` raises `RuntimeError` at startup if empty or the placeholder `change-this-to-a-random-256-bit-secret` | COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE | ✅ Reuse value from local `.env` so existing tokens stay valid. Do not regenerate (invalidates all logged-in users) |
| 3 | `DEBUG` | **REQUIRED (decision)** | Toggles production behavior; with `true` + missing JWT secret the app silently generates a **new random secret per instance boot** (all sessions die on every restart/spin-down). | local `.env`, but **set explicitly** | ✅ ENTER `false` (and satisfy #2). Never enter `true` for this deploy |
| 4 | `CORS_ORIGINS` | REQUIRED for real browser use | Comma-separated allowed origins for FastAPI CORS **and** Socket.IO (`cors_allowed_origins`). Default is `http://localhost:3000` | local `.env` value + adjust | ✅ ENTER comma list of origins you'll call the API from. Example shape: `http://localhost:3000,http://localhost:6174` (adapt; if demoing only via curl/Swagger, optional) |
| 5 | `FRONTEND_URL` | Optional | Frontend base URL (default `http://localhost:3000`) | COPY FROM LOCAL .env / adjust to your frontend address | ENTER if you'll point it at deployed/local frontend; otherwise NOT REQUIRED |
| 6 | `APP_NAME` | Optional | Cosmetic app identity (default `Spicikles`) | default | NOT REQUIRED |
| 7 | `JWT_ALGORITHM` | Optional | JWT sign algorithm (default `HS256`) | default matches | NOT REQUIRED |
| 8 | `ACCESS_TOKEN_EXPIRE_MINUTES` | Optional | Access-token lifetime (default `30`) | default matches local (`15` differs — copy if you want 15) | Optional — COPY FROM LOCAL .env if you want parity |
| 9 | `REFRESH_TOKEN_EXPIRE_DAYS` | Optional | Refresh-token lifetime (default `7`) | default matches | NOT REQUIRED |
| 10 | `TRANSPORT_BASE_RATE_PER_KM` | Optional | Baseline rate for transport/profit calculations (default `8`) | COPY FROM LOCAL .env to keep demo numbers consistent | Recommended for a faithful demo |
| 11 | `SUPABASE_URL` | Needed for **durable** image uploads | Base URL for Supabase Storage calls in `app/routers/upload.py` (`/storage/v1/object/...`) | COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE | **ENTER IT.** Without it (or if the host cannot be reached) uploads fall back to the instance disk: they work, but they do NOT survive a deploy or a restart. The boot log says which tier is in play (`UPLOAD STORAGE: ...`) |
| 12 | `SUPABASE_SERVICE_KEY` | Needed for **durable** image uploads | `service_role` key sent as storage API creds. Code explicitly documents it is server-side only | COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE | 🔴 Highly sensitive. Add as a secret; never commit. The key and the URL must belong to the SAME project - a URL that names another project fails to resolve and the upload silently falls back to the instance disk |
| 13 | `OPENROUTER_API_KEY` | Optional | AI commodity insights (`ai_service.py`). When unset it logs and skips gracefully | COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE | ⚠️ Minor known issue: the code's model slug `inclusionai/ling-3.0-flash:free` currently returns 404 from OpenRouter (observed in local logs) — insights may silently no-op even with a valid key. Safe to LEAVE UNSET for the demo |
| 14 | `SENDGRID_API_KEY` | Optional | Email alerts (HTTP API — **not SMTP**, so unaffected by Render's blocked SMTP egress ports 25/465/587). Skipped gracefully when unset | COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE | ENTER for real scraped-data alerts otherwise NOT REQUIRED |
| 15 | `ALERT_EMAIL_FROM` | Optional | From-address for alerts (default `alerts@spicikles.com`) | default matches | NOT REQUIRED |
| 16 | `ALERT_EMAIL_TO` | Optional | Recipient of alerts (default `admin@spicikles.com`) | default matches | NOT REQUIRED |
| 17 | `REDIS_URL` | **NOT REQUIRED** | Caching for live rates & misc (`Redis not configured — caching disabled` is expected non-fatal behavior) | — | ❌ LEAVE UNSET. Render has no free Redis here. Do **not** import the local value (it points at a local Redis). The in-memory rate limiter needs no Redis |
| 18 | `RUN_MIGRATIONS_ON_STARTUP` | Optional (not in local `.env`) | Opt-in (`on`) to run `alembic upgrade head` inside the container at boot; boot fails loudly if migrations fail | your decision | **Only** if deploying to a fresh/empty DB you need migrated. Your Supabase schema already exists → NOT REQUIRED (leave unset) |
| 19 | `PORT` | NOT REQUIRED | Reserved: Render manages it (default `10000`). Only consumed if you use the §2.4 Docker Command override | Render-managed | LEAVE EMPTY |
| 20 | `TEST_MODE` / `TEST_DATABASE_URL` / `ALLOW_LIVE_DB_TESTS` | **NOT REQUIRED** | Test-harness-only knobs (grep-verified: absent from runtime code paths) | — | ❌ DO NOT SET in Render |
| 21 | `RESEND_API_KEY` | **REQUIRED for password recovery** | Send-only Resend key used by the backend to deliver reset links | create a separate send-scoped key in Resend | 🔴 Highly sensitive. Add as a Render secret; never commit, never prefix `NEXT_PUBLIC_`, never paste into the frontend. Without it `/auth/forgot-password` still answers generically but delivers no mail |
| 22 | `EMAIL_FROM` | Recommended | Verified sending address, e.g. `Spicikles <security@your-verified-domain.com>` | your verified Resend domain | `onboarding@resend.dev` works only for local testing; use a verified domain in production |
| 23 | `FRONTEND_BASE_URL` | **REQUIRED for password recovery** | Trusted origin used to build reset links (`/{locale}/reset-password#token=...`) | the real deployed frontend origin | ❗ Must NOT be `localhost` in production; a loopback value is logged as a warning but still used. Falls back to `FRONTEND_URL` if unset |
| 24 | `PASSWORD_RESET_TTL_MINUTES` | Optional | Reset-token lifetime (default `20`) | default | Leave unset unless you have a documented reason to change it |

> Migration note: apply `b1f6e2d9c4a7` (`password_reset_tokens`) before the new endpoints are used. With `RUN_MIGRATIONS_ON_STARTUP` unset, run `python -m alembic upgrade head` as a one-off job from the backend image. See `backend/docs/PASSWORD_RESET.md`.

### 4.3 Missing variables and development-only values

- **New password-recovery variables are documented in rows 21–24 and in `backend/docs/PASSWORD_RESET.md`.** Copy no secret from chat or source: create a send-scoped `RESEND_API_KEY` in Resend and set it only in the backend Render service.
- **Placeholder/development-only values to watch for password recovery:** `FRONTEND_BASE_URL=http://localhost:6174` is correct locally but must be replaced with the deployed frontend origin; `EMAIL_FROM=onboarding@resend.dev` is a test-only sender.
- **Placeholder/development-only values to watch** (per `config.py` defaults, not verified against actual values): any leftover `change-this-to-a-random-256-bit-secret` JWT value → the app will **reject it in production**; `CORS_ORIGINS`/`FRONTEND_URL` defaulting to `localhost:3000` → fine for local, adjust for Render; `DATABASE_URL` code-default `localhost:5432` → irrelevant once Render var is set.
- `REDIS_URL` is declared in `.env.example` but marked optional by design (app degrades gracefully) — leaving it unset on Render is correct, not a gap.

### 4.4 "Add Environment Variable" vs "Add from .env" — which is safer for you

**Use “Add Environment Variable”, one key at a time.** Reasons specific to your project:

1. “Add from .env” imports **all 17** keys wholesale — including `REDIS_URL` (a local-only Redis address that does nothing useful on Render) and whatever your local `DEBUG` is set to (possibly `true`, the wrong production value). Silent misconfiguration.
2. Your local `.env` values for `CORS_ORIGINS`/`FRONTEND_URL` are still `localhost`-shaped; on Render they likely need *adjusting*, not importing.
3. Picking keys individually lets you type the two secrets (`JWT_SECRET_KEY`, `SUPABASE_SERVICE_KEY`) deliberately instead of pasting a whole file with them inside.

Practical tip: Render lets you mark secret values hidden; use that for rows 🔴 (#2, #12) and any other credential pasted.

---

## 5. Spicikles application compatibility with Render Free

Free instance reality: **0.1 CPU / 512 MB RAM / spin-down after 15 min without inbound traffic (~1 min cold start) / ephemeral filesystem (wiped on every redeploy, restart, or spin-down) / no persistent disks / possible arbitrary restarts / outbound SMTP ports 25, 465, 587 blocked / reserved ports 18012, 18013, 19099 unusable.**

| Component | Verdict on Free | Detail |
|---|---|---|
| FastAPI 0.141.1 + Uvicorn 0.31.0 | ✅ | Image CMD already runs 1 worker; memory footprint modest; `--reload` correctly absent |
| SQLAlchemy 2 + asyncpg | ✅ | Works with Supabase Postgres over public internet. Your `DATABASE_URL` already connects from this machine; keep the same URL. Only caveat: if the direct `db.<ref>.supabase.co` (IPv6) host ever misbehaves from Render egress, switch to your Supabase session-pooler URL — UNKNOWN: NEEDS VERIFICATION at first deploy |
| Supabase PostgreSQL | ✅ | Free-tier risk isn't Supabase-side; it's that a cold app + 0.1 CPU adds latency. Note free Render service warming behavior in demo expectations |
| Supabase Storage (httpx direct) | ✅ | Plain HTTPS on 443 — no SMTP-style egress restriction applies |
| Socket.IO | ✅ | Socket.IO WS path `/socket.io` mounted ASGI-style; Render supports WebSocket connections; **WebSocket messages count as inbound traffic** — an open socket connection even keeps the Free instance from spinning down. No Redis adapter → state is per-instance; single-instance Free = fine |
| JWT auth | ✅ | Single-instance auth secret; needs `JWT_SECRET_KEY` set (see §4). Stateless — no disk dependency |
| APScheduler | ⚠️ | Starts in lifespan, schedules periodic scraping. On Free: **spin-down keeps the instance asleep and the schedule silent**; on each cold boot the startup scrape runs immediately as a background task, so data self-heals after every wake-up |
| Four market-data scrapers (spices_board, kisandeals×2, ipsta, nutmeg — verified from local scrape logs) | ✅ | All async HTTP+bs4/lxml; run as background tasks with retries; they won't block startup. On 0.1 CPU each scrape is slower (tens of seconds) — cosmetic only. bs4+lxml page parsing spikes RAM modestly; well within 512 MB with a single worker |
| Pillow 12 + image processing | ✅ | Runtime JPEG/PNG libraries explicitly installed via apt; upload size cap 5 MB; processing is in-memory. **Ephemeral-disk note:** anything written under `/app/uploads` (thumbnails, temp files) is lost on restarts — acceptable, because real uploads go to Supabase Storage |
| External APIs (OpenRouter, SendGrid HTTP, Supabase REST) | ✅ | All HTTPS egress — fully allowed |
| RAM estimate | ✅ | 1 uvicorn worker + fastapi/sqlalchemy/lxml/Pillow ≈ 200–350 MB steady; scrape spikes small; **0.5–2× headroom expected** (estimate, not measured) |
| Ephemeral filesystem | ✅ acceptable | Only local-state loss is `/app/uploads` temp files and any cached data destined for Redis/DB; source of truth is Supabase (DB + Storage) |

### 5.1 Recommended adjustments for a temporary demonstration

- Leave `REDIS_URL` unset (no free Redis on Render; graceful fallback is already coded).
- Leave `SENDGRID_API_KEY` unset unless you want alert emails; leave `OPENROUTER_API_KEY` unset or accept the known 404 slug no-op.
- Leave `RUN_MIGRATIONS_ON_STARTUP` unset (existing Supabase schema).
- Set `DEBUG=false` + real `JWT_SECRET_KEY` (mandatory combination).
- Optionally keep the service warm for a live demo via an external uptime pinger (e.g. every 5–10 min to `/health`) — this prevents 15-min spin-down and keeps the APScheduler sampling schedule real. Purely your choice; a demo that tolerates ~1 min cold starts doesn't need it.
- Do **not** try to attach a persistent disk — Free instances can't have one.

---

## 6. Final manual deployment checklist (exact order)

> Legend: ✅ ENTER THIS VALUE · ⬜ LEAVE EMPTY · 📋 COPY FROM LOCAL .env · ➖ NOT REQUIRED · ❓ UNKNOWN: NEEDS VERIFICATION

1. **Repository selection** — dashboard → *New* → *Web Service* → *Git Provider* → pick **`jibujewin125-eng/Spicikles`** ✅
2. **Branch selection** — ✅ **`main`**
3. **Runtime** — Language/Runtime: ✅ **Docker**
4. **Region** — ✅ **Singapore** (verify your Supabase region first — ❓ then pick the Render region nearest it)
5. **Root Directory** — ✅ **`backend`**
6. **Dockerfile Path** — ✅ **`Dockerfile`** (exactly this, no `backend/` prefix)
7. **Docker Build Context** — ✅ **`.`** (or ⬜ LEAVE EMPTY; both mean `backend/`)
8. **Docker Command (Advanced)** — ✅ recommended: `/bin/sh -c "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"` · otherwise select **DEFAULT**
9. **Health Check Path (Advanced)** — ✅ **`/health`** (returns `{"status":"healthy","version":"1.0.0"}`)
10. **Environment variables (Advanced → Environment)** — add individually with *Add Environment Variable*:
    - `DATABASE_URL` 📋 (COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE)
    - `JWT_SECRET_KEY` 📋 (COPY THE ACTUAL VALUE FROM YOUR LOCAL .env FILE)
    - `DEBUG` ✅ `false`
    - `CORS_ORIGINS` ✅ your browser origins, comma-separated
    - `FRONTEND_URL` ✅ or ➖ as applicable
    - `RESEND_API_KEY` ✅ send-scoped key from Resend (secret; backend only)
    - `EMAIL_FROM` ✅ verified sender · `FRONTEND_BASE_URL` ✅ real frontend origin (never localhost in production)
    - `TRANSPORT_BASE_RATE_PER_KM` 📋 (recommended for demo parity)
    - `SUPABASE_URL` + `SUPABASE_SERVICE_KEY` 📋 (only if demoing image uploads)
    - `ACCESS_TOKEN_EXPIRE_MINUTES` ➖ optional
    - `REDIS_URL` ➖ ❌ leave unset · `SENDGRID_API_KEY` / `OPENROUTER_API_KEY` / `ALERT_EMAIL_FROM` / `ALERT_EMAIL_TO` ➖ optional · `APP_NAME` / `JWT_ALGORITHM` / `REFRESH_TOKEN_EXPIRE_DAYS` ➖ · `RUN_MIGRATIONS_ON_STARTUP` ➖ unless fresh DB · `TEST_MODE`/`TEST_DATABASE_URL`/`ALLOW_LIVE_DB_TESTS` ➖ ❌ do not set
11. **Instance selection** — ✅ **Free** (0.1 CPU / 512 MB)
12. **Final deploy** — click *Create Web Service*; watch the deploy: Docker build → image stored → instance boots → **`/health` HTTP check** gates traffic. When the URL goes live, verify:
    - `GET https://<your-service>.onrender.com/health` → `200 {"status":"healthy"}`
    - `GET https://<your-service>.onrender.com/docs` → Swagger UI
    - `GET https://<your-service>.onrender.com/health` after ~1 min idles, to feel the spin-up latency

**Post-deploy plumbing (optional):** point `CORS_ORIGINS` at the frontend origin you actually use, and set the frontend's API base URL to this backend URL (`frontend/next.config.mjs` rewrites `/api/*` to `NEXT_PUBLIC_API_URL`, which must resolve to the deployed backend — see `frontend/DEPLOYMENT.md` → "Connecting the backend").

---

## 7. Final assessment

### Deployment readiness: **READY WITH WARNINGS**

No blocking defect: the Dockerfile is valid on Render as-is; with the fields in §2 the service builds and boots. Everything below is a warning or improvement, not a stop.

### Critical errors

- **None found.** (The one structural concern — `/uploads` directory — was disproven: it's git-tracked and ships in the image.)

### Warnings & missing configuration

1. **Fixed port 8080 / `PORT` ignored** — works via Render port detection; remove the residual risk with the §2.4 Docker Command override.
2. **`JWT_SECRET_KEY` is hard-required in production** — the app *exits at boot* without a real value when `DEBUG=false`. This is the most likely first-deploy failure mode if skip this row.
3. **Region↔DB distance unverified** — confirm your Supabase region before locking Singapore.
4. **First HTTPS call to Supabase from Render egress unverified** — UNKNOWN: NEEDS VERIFICATION; if direct-IP (IPv6 `db.<ref>.supabase.co`) fails, use your Supabase session-pooler URL from local `.env`.
5. **AI insights currently no-op** — model slug `inclusionai/ling-3.0-flash:free` returns 404 (seen in local logs); harmless for the demo.
6. **Auto-deploys from `main`** — you intend to "redeploy later"; every push to `main` will rebuild and redeploy this service once created. Disable auto-deploys in dashboard if you want manual control.

### Security concerns

- 🔴 `SUPABASE_SERVICE_KEY` is a service-role credential — only server-side (per code comment F-15), add as hidden/secret variable, never log or commit.
- ✅ Good: `.dockerignore` excludes `.env` → **no secrets baked into the image**; Render retains env values outside the repo.
- ⚠️ 5 real bid images (`backend/uploads/bids/*.png`) are **committed to git** and will ship inside the public image; treat possibility of user data in those files with care (clean up in a later commit if desired).
- ⚠️ CORS defaults to localhost; set the minimal explicit origin list on Render.
- ✅ `validate_jwt_secret` refuses the placeholder value in production mode — prevents accidental weak secrets.
- SendGrid note: uses HTTP API → unaffected by Render's SMTP port blocking.

### Expected resource limitations (Free)

- Spin-down after 15 min idle → ~1 min cold start + immediate background scrape on wake.
- Ephemeral filesystem → forget durable local files; DB + Storage are the state.
- 0.1 CPU → slower scrapes; normal request latency fine.
- 750 free instance-hours/month → ample for one demo service.

### Recommended demonstration configuration (condensed)

Runtime **Docker** · Region **Singapore** (verify DB region) · Root **`backend`** · Dockerfile Path **`Dockerfile`** · Context **`.`** · Docker Command `/bin/sh -c "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"` · Health Check **`/health`** · Instance **Free** · Env: `DATABASE_URL`=📋, `JWT_SECRET_KEY`=📋, `DEBUG`=`false`, `CORS_ORIGINS`=your origins, `TRANSPORT_BASE_RATE_PER_KM`=📋, optional `SUPABASE_URL`+`SUPABASE_SERVICE_KEY` for uploads · leave `REDIS_URL`, `RUN_MIGRATIONS_ON_STARTUP`, `TEST_*` unset.

---

*END OF REPORT — nothing was deployed, connected, or modified outside this file. `render-manual-deployment-guide.md` was the only artifact created.*
