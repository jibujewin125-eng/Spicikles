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

Today the public reachability comes from a **Cloudflare Quick Tunnel** from
the developer machine (`cf tunnels quick-start http://localhost:8000`),
free and without a domain. The current public backend URL is baked into
`frontend/.env.production.local`. Full procedure, the URL-rotation steps and
the named-tunnel upgrade path are documented in `DEPLOYMENT.md` →
"Connecting the backend". Requirements checklist whenever the backend URL
changes:

1. Update `NEXT_PUBLIC_API_URL` in **`frontend/.env.production.local`**
   (production builds) — `.env.local` keeps the dev value `http://localhost:8000`.
   Note the env precedence gotcha: `.env.local` **outranks** `.env.production`,
   so the production value must live in `.env.production.local`, not
   `.env.production`.
2. Redeploy: `cd frontend && npx vinext-cloudflare deploy` (no need to add a
   Worker var; the value is statically inlined into the worker and client
   bundles at build time).
3. `backend/.env` `CORS_ORIGINS` must include
   `https://spicikles-frontend.jibujewin125.workers.dev` (socket.io chat
   connects cross-origin; same-origin `/api` calls bypass CORS), then
   restart uvicorn.
4. Cookies remain hard-coded `Secure`/HttpOnly with `SameSite=Lax`; they bind
   to the `*.workers.dev` origin via the same-origin proxy, so no cookie
   domain configuration is needed.
5. Re-smoke: `/api/health` → 200, `POST /api/auth/login` with dummy creds →
   401 FastAPI JSON (proves the pipeline without creating accounts).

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
