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

- **FastAPI backend (`../backend`)** remains a *separate service*. It is
  publicly reachable through a **Cloudflare Quick Tunnel**
  (`https://button-methods-buffalo-hosts.trycloudflare.com` → proxied to
  `http://localhost:8000` on the developer machine). Auth, listings, bids and
  real-time chat therefore work on the deployed site **while the local backend
  and this tunnel process are running** — see "Connecting the backend".
  Quick-tunnel hostnames are temporary: restarting the tunnel yields a new
  URL that must be re-baked (procedure below).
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
to `process.env.NEXT_PUBLIC_API_URL` (inlined at build). Public reachability
is provided by a **Cloudflare Quick Tunnel** (free, no domain needed):

1. Start FastAPI locally: from `backend/` with the project venv —
   `python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`.
2. Start the tunnel connector: from the repo root —
   `node frontend\node_modules\cf\bin\cf tunnels quick-start http://localhost:8000`
   (kept running; prints the `https://<words>.trycloudflare.com` URL).
3. Bake the URL: `frontend/.env.production.local` →
   `NEXT_PUBLIC_API_URL=https://<words>.trycloudflare.com`.
4. Redeploy: `cd frontend && npx vinext-cloudflare deploy`.
5. Allow the browser origins server-side: `backend/.env` —
   `CORS_ORIGINS` must include `https://spicikles-frontend.jibujewin125.workers.dev`
   (socket.io connects cross-origin; same-origin `/api` calls bypass CORS).
   Restart uvicorn after editing.

**When the quick tunnel restarts** (or the machine reboots), Cloudflare issues
a *new* hostname: repeat steps 2–4 (step 5 is one-time per site URL).

**Stability upgrade path (free, requires a domain you own):** a named tunnel
`spicikles-backend` was already created — ID
`e0b61451-37b2-4e80-bae3-1e45d619009a`; its connector credentials sit in
`backend/.cloudflared/tunnel-credentials.json` (git-ignored). Attach your
zone's hostname to that tunnel (`cf` → tunnels routes; or dashboards →
Zero Trust → Tunnels), then point `.env.production.local` at that hostname —
URL never changes again.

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
5. **Node 22.22.2 / npm 10.9.7** verified as the working toolchain.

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
