# Spicikles (Spicikles) — Task Tracker

> Full-stack spice trading platform (FastAPI + Next.js).
> Last updated: 2026-09-27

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
- Rate limiting on public endpoints
- Pagination standardisation across all list endpoints
- Background task queue (Celery or similar) for scraper jobs
- Alembic auto-upgrade on startup is broken on Windows (`WinError 2`); run `python -m alembic upgrade head` manually
- `traders/[id]` still exposes a raw trader UUID in the URL — the bid `public_id` treatment was not applied to traders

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
- `npm run lint` reports 28 pre-existing errors (`react-hooks/set-state-in-effect` and similar) in files unrelated to the current work
- The white button labels on the `#16a34a` fill measure 3.3:1 — passes AA for large text and UI shapes, short of the 4.5:1 a 14px label wants. Accepted product decision; one-line fix documented in `DESIGN.md`
- `e2e/fixtures/auth.ts` signs in as `farmer@test.com` / `TestPass123!`, which does not exist in the dev database

---

## Technical Debt

- **payments.py** — entire router stubbed out; no payment logic present
- **token_guard.py** — middleware removed; no usage-tier enforcement
- **SubscriptionEvent model** — removed from ORM layer
- **User model columns** — `tier`, `tokens_remaining`, `token_version` dropped
- **UpgradeModal.tsx** — frontend component removed
- **Infra scripts** — `profit analyser.cpp` at root looks out of place; consider moving or removing
- **Test coverage** — docs/TESTING_GUIDE.md may be stale relative to actual test counts
