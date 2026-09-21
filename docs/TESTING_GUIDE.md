# Testing Guide — Spicikles

## Quick Start

### Backend Tests (80 tests)
```bash
cd backend
set TEST_MODE=1
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
python -m pytest tests/ -v --tb=short
```

### Frontend Tests (13 tests)
```bash
cd frontend && npx vitest run
```

### E2E Tests (6 tests)
```bash
cd frontend && npx playwright test --reporter=list
```

## Test Files

| File | Tests | Coverage |
|------|-------|----------|
| `backend/tests/test_auth.py` | 12 | Register, login, /me, change-password, refresh, security-status |
| `backend/tests/test_auth_flow.py` | 6 | Full login→me→change-pw→login-new flow, refresh rotation, logout |
| `backend/tests/test_settings.py` | 8 | /settings/user, /notifications/preferences, /settings/privacy, sessions |
| `backend/tests/test_chat.py` | 7 | /chat/conversations, messages, by-bid, by-expression |
| `backend/tests/test_rates.py` | 5 | /rates/live, /rates/chart, /rates/historical, /traders/map/farmers |
| `backend/tests/test_rate_limiter.py` | 2 | Rate limiter bypass, change-password without rate limit |
| `backend/tests/test_security.py` | 8 | 2FA setup/verify/disable, account deactivate |
| `backend/tests/test_notifications.py` | 5 | /notifications, unread-count, read-all, cleanup |
| `backend/tests/test_marketplace.py` | 3 | /marketplace/listings, product/:id |
| `backend/tests/test_calendar.py` | 4 | /calendar/dashboard, entries, create entry |
| `backend/tests/test_profit.py` | 3 | /profit/calculate, missing fields |
| `backend/tests/test_traders.py` | 4 | /traders/nearby, profile, stats |
| `backend/tests/test_analytics.py` | 4 | /analytics/overview, sales, recommendations |
| `backend/tests/test_activity_geo.py` | 4 | /activity, /geo/search |
| `backend/tests/test_users.py` | 5 | /users/profile, expressions, transactions, update |
| `frontend/__tests__/api.test.ts` | 4 | API wrapper, GET/POST, auth headers, isOfflineError |
| `frontend/__tests__/chat.test.ts` | 6 | fetchConversations, fetchMessages, sendMessage, checkBid, fetchConversation |
| `frontend/__tests__/auth.test.tsx` | 2 | AuthProvider, useAuth exports |
| `frontend/e2e/auth.spec.ts` | 6 | Login/register pages, auth redirect, navigation, legal pages |

## Total: 135 tests (102 backend + 20 frontend + 13 E2E)

## Important Notes

- **Backend `TEST_MODE=1`** bypasses rate limiting. Required for repeatable tests.
- Backend tests use **real Supabase DB** — tests create test users with random emails.
- Rate limiter is in-memory — restart server to clear state if needed.
- E2E tests need frontend running on port 6174.
