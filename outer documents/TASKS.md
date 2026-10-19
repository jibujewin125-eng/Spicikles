# Spicikles (Spicikles) — Task Tracker

> Full-stack spice trading platform (FastAPI + Next.js).
> Last updated: 2026-10-19

---

## Completed

| # | Task | Date |
|---|------|------|
| 1 | Upload auth fix | — |
| 2 | Bid delete fix | — |
| 3 | Error-message audit | — |
| 4 | 11 deployment fixes | — |
| 5 | Profit analyser full implementation + UI | — |
| 6 | Registration validation | — |
| 7 | SQL injection audit | — |
| 8 | 10 bid/marketplace bugs | — |
| 9 | ImageWithFallback fix | — |
| 10 | Product detail filter fix | — |
| 11 | Images rewrite removal | — |
| 12 | Active_until validator removal | — |
| 13 | Messages topbar fix | — |
| 14 | AppShell Header hidden for messages | — |
| 15 | Custom 404 pages (root + locale) | — |
| 16 | Test trader removal | — |
| 17 | Avatar bug fix | — |
| 18 | Typography overhaul | — |
| 19 | Account upgrade (Radix dropdown) | — |
| 20 | Contact i18n fix | — |
| 21 | Border cleanup | — |
| 22 | Contact MISSING_MESSAGE fix | — |
| 23 | Login redirect behavior confirmed | — |
| 24 | Map search card docked | — |
| 25 | Trader map geolocation wired | — |
| 26 | FAQ discoverability | — |
| 27 | FarmerInfoCard z-index fix | — |
| 28 | About Us page + CTA gated | — |
| 29 | About links in Settings + Footer + AppShell | — |
| 30 | profit.py duplicate processing_cost kwarg fix (500 error) | — |
| 31 | Brand migration → Spicikles (~69 files, ~360 edits) | 2026-09-21 |
| 32 | Documentation files (PRD, ARCHITECTURE, RULES, MEMORY, TASKS, SECURITY_AUDIT, TESTING_GUIDE) | 2026-09-21 |
| 33 | 2FA QR code fix (client-side rendering) | 2026-09-21 |
| 34 | 2FA info message + backup codes reduced to 2 | 2026-09-21 |
| 35 | 2FA verify accepts backup codes | 2026-09-21 |
| 36 | 2FA login enforcement (temp token flow) | 2026-09-21 |
| 37 | 2FA recovery flow (admin email → recovery code) | 2026-09-21 |
| 38 | **PRODUCTION HARDENING — 6 Phases Complete** | 2026-09-22 |
| 39 | Phase 1: Alembic migrations (baseline stamped, dev auto-upgrade) | 2026-09-22 |
| 40 | Phase 2: Scraper resilience (circuit breaker, backoff, health monitoring) | 2026-09-22 |
| 41 | Phase 3: E2E testing (Playwright expanded to ~40 tests, 4 spec files) | 2026-09-22 |
| 42 | Phase 4: Chat UX (typing indicators, online status, read receipts, optimistic msgs) | 2026-09-22 |
| 43 | Phase 5: Production Docker (multi-stage, non-root, healthcheck, resource limits) | 2026-09-22 |
| 44 | Phase 6: CI/CD (GitHub Actions lint/test/build/deploy) | 2026-09-22 |
| 45 | Route transition system — global Leaf Lottie overlay (`components/navigation/`) | 2026-09-27 |
| 46 | Leaf loader playback fix (lottie-react ignores `autoplay` under reduced motion) | 2026-09-27 |
| 47 | Profit Analyzer split-screen workspace (input left / result right, live results) | 2026-09-27 |
| 48 | Brand green unification — 11 greens collapsed into one ramp (`brand` + `brand-text`) | 2026-09-27 |
| 49 | Bid `public_id` — internal UUID no longer reaches the browser (alembic `b7c1f4a92d10`) | 2026-09-27 |
| 50 | Settings → Support & Legal: 6 nested boxes → 4 hairline groups, focus rings, duplicate `/contact` link fixed | 2026-09-27 |
| 51 | Brand identity: new faceted-leaf mark, Fraunces wordmark with amber `i`, favicon + apple-touch-icon + web manifest | 2026-09-27 |
| 52 | Help desk — floating widget for farmers/traders (`components/HelpWidget.tsx`): four issue chips + free text + email-only form, branched success copy, per-view rise animation, mounted in `ClientLayout` on every non-admin page | 2026-10-17 |
| 53 | Help desk backend — `help_tickets`/`help_replies` tables (Alembic `e8f9b2c4a6d7`), public `/help` router (submit / unlock / threads) + admin `/admin/support` router (list, summary, detail, reply, status), `support.read`/`support.manage` permissions + `support_officer` role, audited reply/status actions, SendGrid reply copy, RLS posture for the new tables (`infrastructure/migrations/007_help_desk_rls.sql` wired into `scripts/apply_rls.py`) | 2026-10-17 |
| 54 | 2FA-gated reply reading — widget unlock view verifies a live authenticator code; unknown email / no-2FA / wrong code all answer the same generic `SUPPORT_UNLOCK_FAILED` (401) with a timing-equalised dummy verify; 5 attempts/5h per IP+email | 2026-10-17 |
| 55 | QA fixes from browser E2E: (a) `MissingGreenlet` 500s — lazy `HelpTicket.replies` traversal replaced with explicit child queries in both help routers; (b) `SESSION_ENDPOINTS` in `lib/api.ts` — 401 is the unlock endpoint's own answer, no refresh/auth-expired hijack; (c) `HelpWidget` `stripLocale` strips real locale segments only — the ≤5-char heuristic unwrapped `/admin/support` → `/support` and leaked the launcher into the admin console | 2026-10-17 |
| 56 | Admin console wired for support — sidebar/CommandPalette entries gated on `support.read`, inbox list page (stat tiles, search, status filter) + ticket detail page (message, conversation with `stored only` markers, reply composer, status transitions with audit-reason), `answered` StatusPill tones in `primitives.tsx` | 2026-10-17 |
| 57 | Group-A small-bug clearing: route parsing extracted to `lib/localePath.ts` and `AppShell` switched off the `≤5-char` locale heuristic (the same landmine that bit HelpWidget); dashboard poll failures downgraded to `console.debug` on network-unreachable instead of console-error spam; Alembic auto-upgrade verified working (`sys.executable -m alembic`, docs stale-claim retired); e2e auth fixture repaired + `farmer@test.com` seeded and login-verified | 2026-10-19 |

---

## In Progress

- (none — all production hardening phases complete)

---

## Backlog

### Remaining Production Hardening (4 Phases)

| # | Phase | Description |
|---|-------|-------------|
| 1 | OpenAPI polish | API documentation, response examples, error codes |
| 2 | Analytics improvements | Chart tooltips, responsive layouts, data export |
| 3 | Observability | Structured logging, request tracing, metrics |
| 4 | Security hardening | CSP audit, dependency scanning, input sanitization |

### Payment Reinstatement (7 Steps)
Step-by-step guide at `backend/app/routers/payments.py:1-17`.

1. Restore full `payments.py` with Razorpay integration
2. Add `_fastapi_app.include_router(payments.router)` in `main.py`
3. Set env vars: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PREMIUM_PLAN_ID`
4. Restore `SubscriptionEvent` model in `models/__init__.py`
5. Restore `tier`, `tokens_remaining`, `token_version` columns on User model
6. Restore `token_guard.py` middleware
7. Restore `UpgradeModal.tsx` in frontend

### UI / UX
- ~~Profit analyser view switcher (in-page, approved plan)~~ — **done**, replaced by the split-screen workspace
- Mobile responsive polish pass
- Loading/skeleton states audit

### Backend
- ~~Rate limiting on public endpoints~~ — **done** for `/contact` and `/help` (submit 5/h per IP and per email; thread unlock 5/5h per IP+email); other public routers still open
- Pagination standardisation across all list endpoints
- Background task queue (Celery or similar) for scraper jobs
- ~~Alembic auto-upgrade on startup is broken on Windows (`WinError 2`)~~ — **fixed**: `main.py` invokes `sys.executable -m alembic upgrade head` instead of the bare command (verified 2026-10-19, exit 0, no-op at head)
- `traders/[id]` still exposes a raw trader UUID in the URL — the bid `public_id` treatment was not applied to traders
- E2E coverage for the widget's unlock **success** path needs a scripted 2FA-enabled account (the wrong-code/generic-refusal path is covered)

### DevOps
- Staging environment
- Automated backup strategy
- Log aggregation / monitoring

---

## Roadmap

| Phase | Focus | Status |
|-------|-------|--------|
| Phase 1 | Core marketplace, auth, bidding | Done |
| Phase 2 | Profit analyser, trader map, i18n | Done |
| Phase 3 | Production hardening (Alembic, scraper resilience, chat UX, Docker, CI/CD) | Done |
| Phase 4 | Payments, premium tiers, token gating | Pending |
| Phase 5 | Analytics dashboard, admin tools | Not started |
| Phase 6 | Mobile app (React Native), push notifications | Not started |

---

## Known Issues

- ~~Profit analyser view switch not yet implemented (approved plan exists)~~ — **done**; the page is now a two-panel workspace with live results
- Payment system fully removed — needs reinstatement via 7-step guide
- `npm run lint` reports **30 errors / 3 warnings** — the pre-existing `react-hooks/set-state-in-effect` style baseline; help-desk work added zero new errors (2026-10-17 full-repo run)
- The white button labels on the `#16a34a` fill measure 3.3:1 — passes AA for large text and UI shapes, short of the 4.5:1 a 14px label wants. Accepted product decision; one-line fix documented in `DESIGN.md`
- ~~`e2e/fixtures/auth.ts` signs in as `farmer@test.com` / `TestPass123!`, which does not exist in the dev database~~ — **fixed 2026-10-19**: the account now exists (registered via `/auth/register`, login verified) and the fixture was also repaired — it used to log in and then close the context, returning a *fresh empty* one, so `authedPage` was never authenticated; it now returns the logged-in context
- Dev database carries a handful of QA tickets (`qa.help.*@example.com`, `anon_help@…`) from browser QA — harmless, unlinked to accounts, no delete endpoint by design
- `AppShell.tsx` shares the old `segments[1].length <= 5` locale heuristic that bit `HelpWidget` (see task 55). At runtime URLs arrive locale-less (`localePrefix: "as-needed"`), so `/admin/support` parses as `/support` there too. Effect is limited to landing/auth/BottomNav gating; same known-locales fix is a cheap follow-up
- `uvicorn --reload` on Windows can fire its "Reloading..." warning but never restart the child, so edits silently don't take effect. Run the dev backend without `--reload` when iterating (the limiter also resets on restart, which doubles as a rate-budget clear)

---

## Technical Debt

- **payments.py** — entire router stubbed out; no payment logic present
- **token_guard.py** — middleware removed; no usage-tier enforcement
- **SubscriptionEvent model** — removed from ORM layer
- **User model columns** — `tier`, `tokens_remaining`, `token_version` dropped
- **UpgradeModal.tsx** — frontend component removed
- **Infra scripts** — `profit analyser.cpp` at root looks out of place; consider moving or removing
- **Test coverage** — docs/TESTING_GUIDE.md may be stale relative to actual test counts
