# Spicikles (Spicikles) — Task Tracker

> Full-stack spice trading platform (FastAPI + Next.js).
> Last updated: 2026-09-20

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

---

## In Progress

- **Profit analyser in-page view switch** — plan approved, implementation pending
- **6 documentation files** — being generated (SECURITY_AUDIT.md, TESTING_GUIDE.md, etc.)
- **Payment reinstatement** — 7-step guide exists in `backend/app/routers/payments.py`

---

## Backlog

### Payment Reinstatement (7 Steps)
Step-by-step guide at `backend/app/routers/payments.py:1-17`.

1. Restore full `payments.py` with Razorpay integration
2. Add `_fastapi_app.include_router(payments.router)` in `main.py`
3. Set env vars: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PREMIUM_PLAN_ID`
4. Restore `SubscriptionEvent` model in `models/__init__.py`
5. Restore `tier`, `tokens_remaining`, `token_version` columns on User model
6. Restore `token_guard.py` middleware
7. Restore `UpgradeModal.tsx` in frontend

### Documentation
- Complete remaining docs in `/docs`
- API reference docs
- Deployment guide
- Contributing guide

### UI / UX
- Profit analyser view switcher (in-page, approved plan)
- Mobile responsive polish pass
- Dark mode support
- Loading/skeleton states audit

### Backend
- Rate limiting on public endpoints
- Pagination standardisation across all list endpoints
- Background task queue (Celery or similar) for scraper jobs
- Database migration tooling (Alembic)

### DevOps
- CI/CD pipeline (GitHub Actions)
- Staging environment
- Automated backup strategy
- Log aggregation / monitoring

---

## Roadmap

| Phase | Focus | Status |
|-------|-------|--------|
| Phase 1 | Core marketplace, auth, bidding | Done |
| Phase 2 | Profit analyser, trader map, i18n | Done |
| Phase 3 | Payments, premium tiers, token gating | Pending |
| Phase 4 | Analytics dashboard, admin tools | Not started |
| Phase 5 | Mobile app (React Native), push notifications | Not started |

---

## Known Issues

- Profit analyser view switch not yet implemented (approved plan exists)
- Payment system fully removed — needs reinstatement via 7-step guide
- `docs/` directory incomplete (3 of 6 files generated)

---

## Technical Debt

- **payments.py** — entire router stubbed out; no payment logic present
- **token_guard.py** — middleware removed; no usage-tier enforcement
- **SubscriptionEvent model** — removed from ORM layer
- **User model columns** — `tier`, `tokens_remaining`, `token_version` dropped
- **UpgradeModal.tsx** — frontend component removed
- **Infra scripts** — `profit analyser.cpp` at root looks out of place; consider moving or removing
- **Env vars** — `.env.example` may be stale relative to actual required vars
- **Test coverage** — only 3 docs in `/docs`, no dedicated test suite beyond `__tests__/` and `e2e/`
