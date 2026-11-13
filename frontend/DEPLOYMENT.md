# Spicikles Frontend — Deployment

Hosting for the Spicikles marketplace frontend on **Cloudflare Workers** via the
**vinext** Next.js-compatible runtime. Public URL:

> **https://spicikles-frontend.jibujewin125.workers.dev**

Worker name: `spicikles-frontend` · Version ID `9015b4a7-d2c2-4dda-8f98-7919f836101a`

## Architecture

```text
USERS → HTTPS → CLOUDFLARE WORKERS (`spicikles-frontend`)
                     │
                     ├─ vinext runtime (Next.js App Router compat; RSC + SSR)
                     ├─ static assets            → ASSETS binding (free)
                     ├─ data cache               → KV (VINEXT_KV_CACHE, free tier)
                     ├─ ISR/CDN cache            → Workers Cache (free)
                     ├─ /api/*, /uploads/*       → rewritten to the FastAPI backend
                     └─ Supabase-hosted images   → loaded directly by URL (unoptimized)
```

- **FastAPI backend (`../backend`)** remains a *separate service*, deployed to
  **Render** at `https://spicikles.onrender.com` (Docker runtime, Free
  instance). Auth, listings, bids and real-time chat therefore work on the
  deployed site against the live backend — see "Connecting the backend".
  The Free instance spins down after 15 minutes without inbound traffic;
  `infra/keepalive-worker/` pings it every 10 minutes from a Cloudflare cron
  trigger so it stays awake.
- **Supabase** remains external (image/storage references).
- The dashboard-created Worker named `spicikles` (a template stub) is unrelated
  to this deployment and was left untouched.

## Commands (run inside `frontend/`)

| Purpose | Command |
| --- | --- |
| Local dev (Next.js) | `npm run dev` → http://localhost:6174 |
| Cloudflare local runtime (workerd, production-like) | `npx cf dev` → http://localhost:5173 |
| Production build | `npx vite build` (emits `.cloudflare/output/v0/...`) |
| Deploy (builds, then deploys with `cf`) | `npx vinext-cloudflare deploy` |
| Validate without deploying | `npx vinext-cloudflare deploy --dry-run` |
| Compatibility audit | `npx vinext check` |

Run nothing vinext-related from the repository root; the app tree and all
configs live in `frontend/`. Git-connected (push-to-deploy) Workers Builds
must likewise target `frontend/` — exact dashboard settings are documented in
`CLOUDFLARE_SETUP.md` → "Git-connected builds (Workers Builds)".

## Configuration sources (one source each)

- `next.config.js` — the app config (rewrites, CSP security headers, images,
  next-intl plugin pointing at `i18n/request.ts`).
- `vite.config.ts` — vinext + cache adapters + Cloudflare plugin. It must not
  pass a `nextConfig` override (that produced the "[vinext] … overrides
  next.config.js" drift warning).
- `cloudflare.config.ts` — **typed worker config** for the `cf` CLI
  (`cf/config`'s `defineConfig`/`defineWorker`). This is *not* a Vite config;
  before this deployment, a Vite-shaped file at this path caused the build
  error `Unrecognized key: "plugins"`.
- `i18n/request.ts` — next-intl request config (loads `../messages/*.json`).
- `i18n/routing.ts` — shared `locales` constants (import as `@/i18n/routing`).
- `proxy.ts` — Next 16 proxy (formerly middleware): locale routing, protected
  paths, and a UX-only JWT-decode redirect hint. It **never** gates
  authorization — every protected route re-validates server-side via
  `/auth/me`; role data trusted only from the FastAPI-signed cookie.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | build-time `.env.production.local` (production builds) / `.env.local` (dev) | Public FastAPI base URL. vinext/rolldown **statically inlines** `process.env.NEXT_PUBLIC_*` at build time into both the client and worker bundles — there is **no runtime Worker-var lookup**. It drives the browser's absolute backend calls (socket.io, uploads), the `next.config.js` `/api` + `/uploads` rewrites, and the CSP `connect-src` list. After changing it, re-run `npx vinext-cloudflare deploy`. |
| `NEXT_PUBLIC_SUPABASE_URL` | build-time | Public project URL (storage image URLs) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | build-time | Public anon key |

.env precedence used by this toolchain (Next.js semantics — `.env.local`
**outranks** `.env.production`; this bit us once): a production-build override
must live in **`.env.production.local`**, which loses only to the actual
process environment. `.env.production` alone is silently ignored in favor of
`.env.local`.

There are **no server-side secrets** in the frontend: auth cookies are HttpOnly
and issued by FastAPI (`Secure` always on, `SameSite=Lax`, `path=/`). Real
environment files are git-ignored; `.env.example` is the committed template.

### The backend origin has one home

`frontend/lib/backend-origin.js` exports `PRODUCTION_BACKEND_URL` — the only
place in the repository that names the deployed backend. `next.config.mjs`
(the CSP and the rewrites), `lib/socket.ts` (the browser's Socket.IO origin),
`wrangler.json` and `cloudflare.config.ts` (the runtime vars) all resolve
through it, so no copy of the address can drift.

The env files are per-machine conveniences that **override** it; they are not
the source of truth, because they do not exist on a CI runner. A build with
no environment at all still publishes the production origin — which is the
property that keeps a missing variable from becoming a 403 on every API call.

### The build refuses to publish a wrong origin

`scripts/assert-build-origin.mjs` is the guard. It runs:

- **inside the build** (as a Vite plugin): a loopback backend origin anywhere
  in the build output fails the build. `vinext-cloudflare deploy` runs the
  build in-process and does not catch build errors, so the deploy aborts
  **before anything is uploaded**;
- **after the build** (`npm run verify:build`, and `npm run build:vinext`):
  the built CSP must allow the expected origin, the built rewrite must
  target it, no built file may mention a loopback origin, and the
  repository's declarations must all agree.

The check reads the **artifact**, not the environment: the variable being
set does not prove the published bundle contains it (next.config.mjs once
read it at module scope, before the bundler had loaded any .env file, so the
CSP took the fallback while the rewrite took the real value).

`npm run verify:build` re-checks an existing build without rebuilding it.
Set `SKIP_ORIGIN_ASSERTION=1` only for an intentional local build that must
target a loopback backend — never for a deployment.

CI runs the same build as the `frontend-build` job, with no `.env` files, so
a tree that cannot produce a correct Worker is caught before it is merged.

## Worker bindings (all free-tier)

| Binding | Resource | Source |
| --- | --- | --- |
| `ASSETS` | static assets | `bindings.assets()` |
| `VINEXT_KV_CACHE` | KV namespace `spicikles-frontend-vinext-kv-cache` | `bindings.kv()`, auto-provisioned on deploy |
| `CF_VERSION_METADATA` | version metadata | spread from `createWorkersCacheConfig()` |

**Deliberately absent:** the `IMAGES`/Cloudflare Images binding. That service
is paid, so `imagesOptimizer()` is intentionally not configured;
`next/image` serves images unoptimized (free path). Resizing does not happen
at the edge; loading works.

## Connecting the backend (currently active)

The deployed Worker rewrites browser requests for `/api/*` and `/uploads/*`
to `process.env.NEXT_PUBLIC_API_URL` (inlined at build). The backend is
**deployed on Render** at `https://spicikles.onrender.com` (Docker runtime,
Free instance — see `render-manual-deployment-guide.md`).

Two rules keep this working, and both are enforced in the code:

1. **The build-time value must be the real backend.** `NEXT_PUBLIC_API_URL`
   is statically inlined by vinext/rolldown; there is no runtime lookup.
   - Local builds: `frontend/.env.production.local` →
     `NEXT_PUBLIC_API_URL=https://spicikles.onrender.com`
   - Cloudflare Workers Builds (push-to-deploy): the same value must be set
     as a **build environment variable** in the dashboard, because the
     git-ignored `.env.production.local` does not exist on a CI runner.
   - **If neither is present the build still comes out right** —
     `next.config.mjs` and `lib/socket.ts` both fall back to the production
     backend. A missing build variable can no longer publish a Worker whose
     API calls are refused by Cloudflare's edge (Error 1003).
2. **The backend must allow the browser origin.** `backend/.env` (and the
   Render service's environment) —
   `CORS_ORIGINS` must include
   `https://spicikles-frontend.jibujewin125.workers.dev` (Socket.IO
   connects cross-origin; same-origin `/api` calls bypass CORS).

Redeploying after a backend or configuration change:
`cd frontend && npx vinext-cloudflare deploy`.

**Keep-alive:** the Render Free instance spins down after 15 minutes without
inbound traffic and takes ~25 s to wake. `infra/keepalive-worker/` is a
Cloudflare Worker with a 10-minute cron trigger that pings `/health`, so the
instance stays awake. Check it with `GET /ping` on that Worker.

**If the API suddenly answers 403 on every request:** the deployed Worker is
almost certainly a CI build whose `NEXT_PUBLIC_API_URL` was unset, so its
`/api/*` rewrite points at a loopback address and Cloudflare answers
Error 1003. Confirm by checking the live `Content-Security-Policy` header —
its `connect-src` must list `https://spicikles.onrender.com`. Fix by setting
the build environment variable and redeploying.

**Known pre-existing backend issue** (not deployment-related): the
`spices_board` scraper passes an ISO string for `auction_date` where a
`datetime.date` is expected, so the cardamom upsert fails
(`asyncpg DataError: 'str' object has no attribute 'toordinal'`). Other
scrapers succeed. Tracked separately; intentionally not modified during
deployment.

## Known limitations

1. **Backend availability = local machine + tunnel.** While these are up,
   auth/listings/bids/chat work on the deployed site. If they are down, the
   frontend shows its backend-offline states (no data corruption risk:
   workers reject private-IP fetches).
2. **Quick-tunnel hostname is temporary** — refresh procedure above. The
   named-tunnel path gives a permanent URL once a domain is attached.
3. **No edge image resizing** (paid service intentionally unused).
4. **ESLint debt:** ~30 pre-existing React-19 hook-pattern findings across
   components unrelated to this deployment (auth provider, notification
   context, admin section files). Tracked for a dedicated refactor with QA;
   intentionally not modified during deployment.
5. **Node 24 LTS ("Krypton") / npm 11.19.1** verified as the working
   toolchain. The `engines` field in `package.json` and `frontend/package.json`
   declares `^24.22.0`, and CI pins the same line. Node 26 is deliberately
   avoided: it exposes a native `localStorage` global that shadows jsdom's and
   breaks the theme tests. Use `fnm use 24` (or the `fnm` default) inside
   the project.

## Recovery / rollback

- Previous deployments are versioned in Cloudflare: dashboard →
  Workers → `spicikles-frontend` → Deployments (or `cf workers deployments
  list`) to inspect/roll back; `vinext-cloudflare deploy` publishes a new
  version instantly.
- The Worker config source of truth is `frontend/cloudflare.config.ts` in the
  repo; restore the file and redeploy to reconcile.
- The `spicikles` dashboard Worker and all other account resources were not
  touched.
- `docs/archive/root-vinext-attempt/` preserves the abandoned root-level config
  attempt with an explanation.
