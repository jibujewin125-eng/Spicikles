# Spicikles Frontend — Cloudflare Setup Guide

Operational reference for the Cloudflare side of `spicikles-frontend`. For
architecture, architecture diagram, and change log see `DEPLOYMENT.md`.

## Account & authentication

1. Install dependencies when asked to use Cloudflare tooling:
   ```powershell
   cd frontend
   npm install
   ```
2. Log in (browser device flow; **nothing is pasted into terminals**):
   ```powershell
   npx cf auth login
   ```
3. Confirm:
   ```powershell
   npx cf auth whoami
   npx cf workers list
   ```

Authenticated profile state lives in
`%APPDATA%\xdg.config\cloudflare\config\default.json`; the OAuth token
re-expires after ~24 h — just re-run `cf auth login`.

## Resources provisioned for this deployment

All free-tier; nothing billed:

| Resource | Name / binding | Created |
| --- | --- | --- |
| Worker | `spicikles-frontend` | by deployment |
| KV namespace | `spicikles-frontend-vinext-kv-cache` (`env.VINEXT_KV_CACHE`) | by deployment (auto-provisioned) |
| Static assets | `env.ASSETS` | per build (`.cloudflare/output/v0/...`) |
| Version metadata | `env.CF_VERSION_METADATA` | part of `createWorkersCacheConfig()` |

The `workers.dev` subdomain for the account is `jibujewin125.workers.dev`;
deployment URL:
`https://spicikles-frontend.jibujewin125.workers.dev`.

## Redeploying after code changes

```powershell
cd frontend
npx vinext-cloudflare deploy              # build + deploy
# or
npx vinext-cloudflare deploy --dry-run    # validate only
```

Rollback: every deploy is a version — Dashboard → Workers →
`spicikles-frontend` → Deployments, or `cf workers deployments list`.

## Git-connected builds (Workers Builds) — exact dashboard settings

If the repository is connected to a Cloudflare Workers Builds project (push-
to-deploy), the app must build from `frontend/`. A project left on the repo
root fails every build with:

```
✘ [ERROR] Could not detect a directory containing static files (e.g. html, css and js) for the project
Failed: error occurred while running deploy command
```

Root cause: the repo root has no static output and no worker config — the
app is a vinext Worker built from `frontend/` (see the archived
`docs/archive/root-vinext-attempt/`). Proof the build ran at the root: the
install log's "added 321 packages" matches the **root** package-lock.json
(321 dependencies); `frontend/` has 917.

**Settings → Build & Deploy** (per branch / production):

| Setting | Required value |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npx vite build` |
| Deploy command | `npx vinext-cloudflare deploy` |
| Build watch paths | `frontend/**` (excludes `backend/**`, `docs/**`, root files) |

The `vinext-cloudflare deploy` command rebuilds and deploys atomically; the
explicit `npx vite build` command makes a broken build fail in the build
phase, before anything is published.

**Root directory fallback** (only if `frontend` cannot be set): keep the
default root and rely on the root `package.json` scripts, which delegate into
`frontend/`:

| Setting | Fallback value |
| --- | --- |
| Build command | `npm run build:vinext` |
| Deploy command | `npm run deploy:vinext` |

Do **not** use `npx wrangler deploy` as the deploy command: wrangler is not a
dependency of this pipeline (the deploy CLI is the pinned `cf@^1.0.0-beta.26`
invoked by the pinned `@vinext/cloudflare` `vinext-cloudflare` wrapper).

`frontend/wrangler.json` is codified Worker metadata — the name
(`spicikles-frontend`), compatibility settings, the real `VINEXT_KV_CACHE`
namespace id, and the plain-text `NEXT_PUBLIC_API_URL` var. With the `cf`
deployment tool the wrapper does not parse it at deploy time
(`deploy.js`: `deploymentTool === "cf" ? null : parseWranglerConfig(...)`)
and the authoritative per-build config remains
`.cloudflare/output/v0/.../worker.config.json` (whose `name` derives from
`frontend/package.json`). However, deploy tooling enforces a strict
remote-vs-local configuration check that aborts CI builds when the local
configuration omits resources or variables the remote Worker already has
(KV namespace id, `NEXT_PUBLIC_API_URL`). Those two are therefore declared
in BOTH `frontend/wrangler.json` AND `frontend/cloudflare.config.ts`
(`bindings.kv({ id })` + `bindings.text()`), and must stay in sync with the
values configured on the remote Worker. Keep all of these consistent when
renaming.

**Settings → Build & Deploy → Environment variables** (build-side):

| Variable | Value | Why |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://spicikles.onrender.com` (Render backend) | vinext/rolldown statically inlines it at build time — there is no runtime lookup in vinext, and the git-ignored `frontend/.env.production.local` does not exist on CI runners. The same value is ALSO declared as a runtime var (`wrangler.json` `vars` + `cloudflare.config.ts` `bindings.text()`) so the strict local-vs-remote configuration check passes. **All of these declarations resolve through `frontend/lib/backend-origin.js`, the single source of truth** — edit that file, not a copy, and `npm run verify:build` will prove they agree. |
| `NEXT_PUBLIC_SUPABASE_URL` | public project URL | inlined into image URLs |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public anon key | inlined |

These never need to be runtime secrets: `.env.example` is the committed
template and real env files are git-ignored. Keep dashboard and
`.env.production.local` in sync (single drift trap — documented in
`DEPLOYMENT.md`).

> **Set `NEXT_PUBLIC_API_URL` on the build, not only as a runtime var.**
> The runtime var satisfies the configuration check; it does **not** feed the
> build-time inlining. If a push-to-deploy build runs without the build
> variable, the Worker is published with its `/api/*` rewrite pointing at a
> loopback address, and Cloudflare's edge answers every API call with
> **Error 1003 — "Direct IP access not allowed"** (HTTP 403). The symptom is
> a half-working app: the page shell and static assets load, every data
> call fails. `next.config.mjs` and `lib/socket.ts` now fall back to the
> production backend, so this cannot ship a broken Worker again — but the
> build variable should still be set.

### Verifying a deployment is correctly wired

```powershell
# 1. The live CSP must list the real backend, not a loopback address.
curl -sI https://spicikles-frontend.jibujewin125.workers.dev/ |
  Select-String "content-security-policy"

# 2. The API must answer, not 403.
curl -s https://spicikles-frontend.jibujewin125.workers.dev/api/health
#    -> {"status":"healthy","version":"1.0.0"}
```

## Enabling runtime logs (optional, free)

The beta `cf` CLI typed config cannot yet declare observability, so if request-
level logs are desired in the dashboard:
Dashboard → Workers → `spicikles-frontend` → Observability → enable
(free-tier allotment: 200k events/day). Nothing local changes.

## Backend connectivity (FastAPI — ACTIVE today)

The frontend routes all API traffic through same-origin paths:

```text
/api/*      →  ${NEXT_PUBLIC_API_URL}/*      (rewrite)
/uploads/*  →  ${NEXT_PUBLIC_API_URL}/uploads/*
```

Today the backend is **deployed on Render** at `https://spicikles.onrender.com`
(Docker runtime, Free instance). The public backend URL is baked into the
Worker and client bundles at build time. Full deployment procedure is in
`render-manual-deployment-guide.md`; the frontend wiring is in `DEPLOYMENT.md`
→ "Connecting the backend". Requirements checklist whenever the backend URL
changes:

1. Update `NEXT_PUBLIC_API_URL` in **`frontend/.env.production.local`**
   (local production builds) AND as a **build environment variable** in the
   Workers Builds dashboard (push-to-deploy builds). Note the env precedence
   gotcha: `.env.local` **outranks** `.env.production`, so the production
   value must live in `.env.production.local`, not `.env.production`.
2. Redeploy: `cd frontend && npx vinext-cloudflare deploy` (no need to add a
   Worker var; the value is statically inlined into the worker and client
   bundles at build time).
3. The Render service's `CORS_ORIGINS` must include
   `https://spicikles-frontend.jibujewin125.workers.dev` (socket.io chat
   connects cross-origin; same-origin `/api` calls bypass CORS), then
   restart the service.
4. Cookies remain hard-coded `Secure`/HttpOnly with `SameSite=Lax`; they bind
   to the `*.workers.dev` origin via the same-origin proxy, so no cookie
   domain configuration is needed.
5. Re-smoke: `/api/health` → 200, `POST /api/auth/login` with dummy creds →
   401 FastAPI JSON (proves the pipeline without creating accounts).

**Keep-alive:** the Render Free instance spins down after 15 minutes without
inbound traffic. `infra/keepalive-worker/` pings it every 10 minutes from a
Cloudflare cron trigger so it stays awake; `GET /ping` on that Worker reports
the last ping result.

## Supabase

No Cloudflare-side resources. The frontend only embeds
`NEXT_PUBLIC_SUPABASE_URL` + publishable key (public-safe values). Image
domains are allow-listed in `next.config.js` (`*.supabase.co`).

## Do-not-touch

- Worker `spicikles` (dashboard template stub, unrelated).
- No custom domains, no paid plans, no billing changes — required by the
  project's deployment policy.
- Never run `npm audit fix --force`; the accepted residual vulnerability set
  is documented in `DEPLOYMENT.md` § Limitations.
