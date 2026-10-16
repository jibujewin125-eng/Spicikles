# SPICIKLES — Ultimate Admin Control Center

Build report. Sections A–G as requested.

---

## ⚠️ Read this before starting the backend

`backend/.env` has `DEBUG=true`, and `main.py`'s lifespan runs `alembic upgrade head`
on startup in debug mode.

**Starting the backend will therefore apply migration `c3a9e21f7b40` to the live
Supabase database.** The decision was "write migrations, do not apply". That decision
is not enforced by the code — only by not starting the server. Either set
`DEBUG=false` for the first run, or apply it deliberately with
`alembic upgrade head` from a controlled shell.

**Second warning, by design:** an account with `users.role == 'admin'` but no row in
`admin_assignments` has **zero** administrative permissions. The console will load and
then refuse everything. Run `backend/scripts/provision_admin.py` before expecting to
use it. This fail-closed behaviour is intentional — see §D.

---

## A. Repository assessment

Verified against the actual code, not the spec's assumptions.

| Spec said | Reality found |
|---|---|
| Next.js 14 / React 18 | Next.js 16.3.3, React 19.2.8, Tailwind **v3.4** (not v4) |
| `middleware.ts` | `proxy.ts` |
| TanStack Table for listings | Not installed; registry's `data-table-demo` is client-side. Server-side pagination is required, so `DataTable` is hand-rolled. |
| shadcn CLI install | **Cannot run.** `npx shadcn add` fails npm peer resolution: `react-leaflet@4.2.1` requires React 18, project is React 19. No `.npmrc` exists. Registry components were fetched by script instead. |
| 4 admin endpoints | Confirmed: `stats`, `health`, `traders`, `send-recovery-code`. All now replaced. |
| Separate `listings` table | None exists. Listings are `trader_bids`. |
| Suspensions | Did not exist. `users` had only `is_active`. |

Existing infrastructure that was **preserved**, not replaced:

- `components/layout/AppShell.tsx` already owns the left rail for all routes, so **no
  second sidebar was introduced**. `components/ui/sidebar.tsx` and `hooks/use-mobile.tsx`
  were installed and then deliberately deleted. The console adds an in-content
  section rail instead.
- `users.role` (`farmer`/`trader`/`admin`) is untouched, so registration validation,
  `require_role()` call sites, sidebar nav and login redirects are unaffected.
- Farmer/trader routing and pages are unchanged.

**Dead code found and removed** during the audit (pre-existing, unrelated):

- `scraper_health.py` returned **HTTP 200 with a Forbidden body** — a caller could not
  distinguish a refusal from real data by status code. Now a real 403.
- `auth.py` did not check suspension on login, so a suspended user could simply sign
  in or silently refresh. Now refused at every entry point.
- **Session revocation is commented out** in `deps.py` and `auth.py` (`token_version`).
  Not reinstated — see §G.
- `payments.py` is **not registered** in `main.py`. There are no revenue, settlement or
  refund figures anywhere, and none were invented.
- `maintenance_mode` had no enforcement anywhere. Now enforced by middleware.
- Four `users.py` tests asserted `status_code in (403, 200)` — they could not fail.

---

## B. Features implemented

**20 console pages** under `frontend/app/[locale]/(admin)/admin/`:

| Section | Page | Notes |
|---|---|---|
| Console | `page.tsx` | Live totals + real 7-day deltas + activity chart |
| Action required | `attention/page.tsx` | Backend-assembled from live counts |
| Analytics | `analytics/page.tsx` | DB-computed series; states what is *not* shown and why |
| Accounts | `users/page.tsx` + `[userId]` | Search, filter, sort, suspend / restore / deactivate |
| Verification | `verification/page.tsx` + `[traderId]` | Approve / reject / request-info / withdraw |
| Staff & roles | `staff/page.tsx` | Full permission list shown before granting |
| Listings | `marketplace/page.tsx` + `[bidId]` | End / restore |
| Trading | `trading/page.tsx` + `[expressionId]` | Decline expressions |
| Reports | `reports/page.tsx` + `[reportId]` | Status workflow, assignment, internal notes |
| Announcements | `announcements/page.tsx` | Compose → draft → send, with live preview |
| Settings | `settings/page.tsx` | Typed controls, optimistic concurrency |
| Feature flags | `features/page.tsx` | 2 flags, both enforced in code |
| Emergency | `emergency/page.tsx` | 3 controls with optional self-reversal timer |
| Audit log | `audit/page.tsx` | Filter + expand + CSV export |
| System health | `health/page.tsx` | Platform health **and** per-commodity data freshness |

**Operator convenience** (the follow-up request):

- **URL-persisted state** — filters, sort, page and search live in the query string.
  A view is a link; browser Back walks back through an investigation.
- **Command palette** (`Ctrl`/`Cmd`+K) — permission-filtered section jump + global
  search via `/admin/search`. Aborted on supersede; never marks the backend offline.
- **Undo** on reversible actions, confirm-with-toast instead of silent state flips.
- **Mandatory reasons** with a 5-char minimum enforced client- *and* server-side, so
  every audit entry explains itself. Approving a trader does **not** require one —
  demanding a reason there would only train reviewers to type filler.
- **Server-side pagination** everywhere; the browser never receives a full table.
- shadcn components: `table`, `breadcrumb`, `alert-dialog`, `popover`, `checkbox`,
  `command`, `sheet`, plus a hand-written `calendar` for react-day-picker **v8**
  (the registry revision targets v9). All pinned to Tailwind-v3-compatible revisions.

---

## C. Backend and database changes

### Migration `c3a9e21f7b40_003_admin_control_center.py` — **written, not applied**

`down_revision = b7c1f4a92d10`. Non-concurrent DDL only (the transaction-mode Supabase
pooler rejects `CREATE INDEX CONCURRENTLY`). Full `downgrade()` implemented and
child-before-parent ordering verified.

**New tables (7):** `admin_assignments`, `audit_logs`, `platform_settings`,
`feature_flags`, `emergency_controls`, `content_reports`, `report_notes`,
`announcements`.

**Extended columns:** `users.suspended_at / suspension_reason /
suspension_expires_at / suspended_by`; `traders.verification_status /
verification_note / verified_at / verified_by`.

`traders.verified` stays the single enforcement flag (bid gate + RLS key off it);
`verification_status` carries the richer workflow and is written in the same
transaction so the two cannot drift.

**Append-only audit log** is enforced by a plpgsql trigger
(`prevent_audit_log_mutation` / `trg_audit_logs_append_only`) — **not** by GRANT/REVOKE,
because the application connects as the table owner and would bypass grants.
`audit_logs.actor_id` intentionally has no FK, so deleting a user does not cascade a
hole in the trail.

### 53 admin routes, 25 permissions, 6 roles

`backend/app/routers/admin/` — 12 modules replacing the old single `admin.py`.

`require_permission(...)` reads the role from the database on **every** request, so
revoking access takes effect on the holder's next call, not at token expiry.

### Settings wired into real behaviour

Settings are read through an **isolated session with rollback**
(`runtime_config.py`) — a failed statement in the caller's session would abort its
transaction and take the whole request down.

| Setting | Actually enforced in |
|---|---|
| `security.session_idle_timeout_minutes` | `auth.py` login, 2FA login, 2FA recovery, refresh |
| `marketplace.bid_max_active_days` | `traders.py` listing creation (`ACTIVE_UNTIL_TOO_FAR`) |
| `verification.auto_approve` | `auth.py` registration |
| `platform.display_name` | `Footer.tsx` copyright line, via new `GET /public/settings` |
| `platform.support_email` | `Footer.tsx` contact link, via new `GET /public/settings` |

The two public settings are seeded to **exactly** the values the footer already
hardcoded, and used as its fallback — so nothing changes visually until an admin edits
one. This closes the loop on `public_settings()`, which previously existed but was wired
to nothing.

### Feature flags — trimmed to those that do something

Four flags were originally seeded. On checking, **all four were read by nothing** —
they would have been four fake toggles, exactly what was ruled out. Two now have real
enforcement points:

| Flag | Enforcement |
|---|---|
| `farmer_profit_analyser` | Router-level `feature_gate` on **all** of `/profit` (analyse, history, trends, single read). Gating only the analysis endpoint would leave saved history reachable. |
| `trader_discovery_map` | `feature_gate` on `GET /traders/nearby` |

`announcement_banner` and `trader_marketplace` were **removed** — no banner exists,
and pausing listings is already covered by the emergency controls. Duplicating them as
flags would have been two controls meaning the same thing.

`marketplace.default_currency` was also removed: currency is hardcoded throughout the
price formatters, so the setting changed nothing.

`feature_gate` **fails open** — a flag table that cannot be read leaves the platform
behaving as it did before flags existed, rather than silently withdrawing working
features from users.

### Emergency controls — enforced, not displayed

`EmergencyGateMiddleware`, registered **before** CORS in `main.py` so CORS ends up
outermost. 5-second cached read, also failing open.

- `maintenance_mode` — 503s non-essential traffic but **always** allows `/auth/`,
  `/admin/`, `/health`, `/public/`, `/emergency-status`. An operator must not lock
  themselves out.
- `new_listings_paused` / `bidding_paused` — method + regex matchers, never loose
  prefixes.
- **Reads are never blocked.** A pause stops new activity without hiding data or
  breaking pages already open.
- Refusals are 503 with a stated reason, so a user is told the platform has paused
  that activity rather than seeing a broken page.

### Announcements are delivered, not recorded

Publishing inserts real `notifications` rows and stores the **actual** inserted count.
Drafts are editable and deletable; published announcements are immutable — no fake
"retract", because a notification already delivered cannot be recalled.

---

## D. Security

**Backend is the only enforcement point.** The frontend mirrors the permission list for
nav gating only. Hiding a button is not authorization.

**Fail-closed by default.** An `admin` with no assignment row gets an empty permission
set. `permissions_for_role` returns `frozenset()` for unknown, empty or malformed
roles — a corrupt or removed assignment degrades to *no access*, never to full access.
This is a deliberate trade: a platform that briefly grants more than intended is worse
than one that briefly denies.

**Last-super-administrator protection** is enforced twice — frontend disables the
control, backend raises `LAST_SUPER_ADMIN` — because losing that account would leave
nobody able to restore access. Also blocks self-suspension and self-deactivation.

**Secrets and location never reach the browser or the audit trail.** `audit.redact()`
strips secret keys and **all** location keys before storage, so farmer-location privacy
holds in exports and audit logs too. No farmer coordinates appear in any admin view,
export, or audit record.

**No service-role key in the browser.** Supabase is Postgres-only, via the pooler. RLS
was not disabled. No new column stores a credential.

**Optimistic concurrency on settings.** A write sends the version the page rendered
from; a mismatch is refused with 409 rather than silently clobbering a concurrent
change. Two admins editing one setting is a real scenario.

**Audit trail** records actor, admin role, entity, before/after, reason, outcome, IP
and request id for every consequential action.

**Scoped reverse-proxy API keys** (`api.ts`) were considered and rejected as the
default: a custom 403 page beats a browser basic-auth prompt for clarity, but shared
credentials over plain HTTP are a downgrade. If requested, the mechanism exists but
must be paired with TLS and per-user keys.

---

## E. Testing

### Executed

**Backend — 31 passed, offline.** `backend/tests/test_admin_permissions.py`

```
31 passed in 0.39s
```

Deliberately offline: the root `conftest.py` drives a **live server on `:8000` against
the live database**, which is wrong for a permission table. The suite asserts:

- Full role × permission matrix, written out explicitly — widening a role is a visible
  test failure, not a quiet change.
- Reserved capabilities (`admins.manage`, `system.maintenance`) held by **exactly** the
  super administrator.
- Fail-closed on unknown/empty/malformed roles.
- Analyst is read-only; support officer has no moderation, configuration or security
  surface; verification officer cannot suspend accounts.
- **Every declared permission is enforced by at least one route** — a source scan for
  `require_permission(CONSTANT)`.

**Frontend — 75 passed.**

```
Test Files  9 passed (9)
     Tests  75 passed (75)
```

`npx tsc --noEmit` — **clean, exit 0**.

### Not executed

**Backend — 21 tests collect, 0 run.** `backend/tests/test_admin.py` rewritten from the
four vacuous tests to exact status codes with real assertions. **Requires a running
server** (`localhost:8000`) and writes to whatever database it is pointed at, so it was
not run — it would have mutated the live Supabase instance.

The rewrite matters on its own: the old file asserted
`res.status_code in (403, 200)`, which passes whether the endpoint **refused the caller
or served them**. It could not fail for the reason it existed, and read as coverage.

### Findings the tests produced

Two real defects were caught by the new suite while writing it:

1. **`USERS_ROLES_MANAGE` was declared, granted to super-admin, imported in
   `users.py`, and enforced by nothing.** A permission with no endpoint behind it.
   Removed (constant, `ALL_PERMISSIONS`, `SUPER_ADMIN_ONLY`, dead import).
2. **My own test taxonomy was wrong** — `reports.export` was classified as a write.
   An export reads data and writes nothing; an auditor who cannot take the evidence
   with them cannot audit. Split into `MUTATING_PERMISSIONS` vs `EXPORT_PERMISSIONS`.

---

## F. Setup

### Apply the migration (deliberate, controlled)

```bash
cd backend
& 'venv\Scripts\python.exe' -m alembic upgrade head
```

### Provision the first administrator

```bash
cd backend
& 'venv\Scripts\python.exe' scripts/provision_admin.py --email you@example.com --dry-run
& 'venv\Scripts\python.exe' scripts/provision_admin.py --email you@example.com
```

Refuses non-admin account types. Refuses when a super administrator already exists
without `--force`. Supports `--dry-run`.

### Run

```bash
# backend — set DEBUG=false first, or the migration auto-applies
cd backend; & 'venv\Scripts\python.exe' -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# frontend
cd frontend; npm run dev -- -p 6174
```

### Notes for this repo

- Backend venv is `backend\venv`, **not** `.venv`.
- `shadcn` CLI **cannot** be used here. Use:
  `node scripts/fetch-registry.js <items>` then `node scripts/fix-registry-imports.js`.
  Any `npm install` needs `--legacy-peer-deps`.
- `components.json` has a stale `"utils": "@/components/ui/utils"` alias. Every real
  component imports `@/lib/utils`.
- Admin console is at `/admin`; the global sidebar still shows its single Admin entry.

---

## G. Remaining gaps

**Cannot be built without inventing data — documented, not faked:**

| Gap | Why |
|---|---|
| Revenue / settlement / refunds | `payments.py` is **unregistered** in `main.py`; no transaction or settlement table exists. The analytics page states this explicitly rather than showing an estimate. |
| Verification documents | No upload or storage for identity documents. The review page says plainly that review is based on profile details only, so a reviewer does not believe they have verified more than they have. |
| Spice-category management | 4-value CHECK constraint repeated across 4 tables. Changing it requires a migration plus backfill; out of scope here. |
| Functional session revocation | `token_version` is commented out in `deps.py` and `auth.py`. Not reinstated — changing a token claim invalidates every live session and needs a migration and a rollout plan. |
| Refund/chargeback flows | No payment integration exists. |
| Trader map farmers (`/traders/map/farmers`) | Separate from the farmer→trader discovery endpoint and **not** flag-gated; would leak trader locations if combined carelessly. |

**Deliberate omissions:**

- **No dedicated "platform profile" page.** Branding is a raster asset with "Spicikles"
  painted into the logo; `platform.display_name` is consumed only by the footer
  copyright. A dedicated page would have been a duplicate of Settings. The nav entry was
  removed rather than left as a dead link.
- **Nav entries are not flag-gated.** When `farmer_profit_analyser` is off, the farmer's
  nav still lists the calculator, and the page reports that the tool is unavailable.
  Gating the shared sidebar and bottom nav would mean coupling global layout to a
  settings fetch, risking the farmer/trader flows that had to be preserved. Server-side
  enforcement is what matters; the nav is cosmetic.

**Not done, and would need a decision first:**

- `users.role` is **not** editable from the console. Farmer↔trader conversion would
  orphan profile rows (a trader without a `traders` row cannot bid; a farmer-converted
  trader keeps live bids). Elevation is via `admin_assignments` instead. This is why
  `USERS_ROLES_MANAGE` was removed rather than implemented.
- Nothing is committed. `main` has many pre-existing uncommitted modifications
  unrelated to this work; these were left untouched.
- The migration has not been applied, so nothing above has been exercised against real
  data.