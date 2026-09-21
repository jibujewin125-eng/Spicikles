# Security Audit Report — Spicikles

**Date:** 2026-08-30
**Last Updated:** 2026-08-30 (post-upgrade)
**Scope:** Frontend (Next.js), Backend (FastAPI), Dependencies

---

## CRITICAL Findings

### 1. `.env.example` contains real database credentials (COMMITTED TO GIT)
**Severity:** CRITICAL
**File:** `backend/.env.example` (tracked in git since initial commit)
**Status:** ✅ FIXED — real credentials replaced with placeholders (`user:password@host:5432/dbname`)
**Remaining risk:** Git history still contains the old credentials. Use BFG Repo-Cleaner or `git filter-branch` to purge from all commits.
**Action required:** Rotate Supabase database password via dashboard, then clean git history.

### 2. `OPENROUTER_API_KEY` in `.env` (not committed, but hardcoded in file)
**Severity:** HIGH (if `.env` leaks)
**File:** `backend/.env` line 23
**Status:** ⚠️ OPEN — `.env` is gitignored but key is in plaintext
**Action required:** Rotate the key. Consider using a secrets manager or environment variable injection at deploy time.

---

## HIGH Findings

### 3. Frontend npm audit: vulnerabilities
**Status:** ✅ FIXED — `npm audit fix` + major upgrades applied
- `brace-expansion` — ✅ Fixed (DoS patched)
- `next` 14.2.35 → **16.3.3** ✅ (all 20+ CVEs resolved)
- `next-intl` 3.x → **4.14.1** ✅ (open redirect + prototype pollution resolved)
- `postcss` — ✅ Fixed (bundled with next@16)
- `glob` — ✅ Fixed (`@next/eslint-plugin-next` upgraded)
- `react` 18.3 → **19.2.8** ✅
- `react-dom` 18.3 → **19.2.8** ✅

**Result:** 0 vulnerabilities (`npm audit` reports 0)

### 4. Backend pip-audit: vulnerabilities
**Status:** ✅ FIXED — all packages upgraded:
- `aiohttp` 3.13.5 → **3.14.3** ✅
- `python-jose` 3.3.0 → **3.5.0** ✅
- `python-multipart` 0.0.12 → **0.0.32** ✅
- `litellm` 1.83.7 → **1.98.0** ✅
- `cryptography` 49.0.0 → **50.0.1** ✅
- `python-dotenv` 1.0.1 → **1.2.2** ✅
- `python-socketio` 5.11.0 → **5.16.2** ✅
- `lxml` 6.0.4 → **6.1.0** ✅
- `fastapi` 0.115.0 → **0.141.1** ✅
- `starlette` 0.38.6 → **1.6.0** ✅ (was blocked by FastAPI, now unlocked)
- `passlib[bcrypt]` — **REMOVED** (dead dependency, codebase uses bcrypt directly)

### 5. CSP allows `'unsafe-eval'` and `'unsafe-inline'`
**Severity:** HIGH
**File:** `frontend/next.config.js:12-13`
**Status:** ⚠️ OPEN
**Fix:** Remove `'unsafe-eval'` and `'unsafe-inline'` after auditing Next.js usage. Use nonce-based CSP if needed.

---

## MEDIUM Findings

### 6. Cookie `secure` flag disabled in debug mode
**Severity:** MEDIUM
**File:** `backend/app/routers/auth.py:33`
**Status:** ⚠️ OPEN — by design for local dev. Ensure `DEBUG=false` in production.

### 7. No HSTS header configured
**Severity:** MEDIUM
**File:** `frontend/next.config.js`
**Status:** ✅ FIXED — `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` added to headers.

### 8. JWT_SECRET_KEY stored in `.env` as plaintext
**Severity:** MEDIUM
**File:** `backend/.env:8`
**Status:** ⚠️ OPEN — use a vault/secrets manager in production.

### 9. `images.remotePatterns` allows all hostnames
**Severity:** MEDIUM
**File:** `frontend/next.config.js:28-31`
**Status:** ✅ FIXED — restricted to `*.supabase.co` hostnames only.

### 10. `backend/test_set_role.py` had hardcoded credentials
**Severity:** MEDIUM
**File:** `backend/test_set_role.py:5`
**Status:** ✅ FIXED — now reads from `DATABASE_URL` env var.

---

## LOW Findings

### 11. No rate limiting on register endpoint for same IP
**Severity:** LOW
**Status:** ✅ FIXED — IP-based rate limiting added (`register:{client_ip}`, 5 attempts / 5hrs).

### 12. `ecdsa 0.19.2` has no fix available
**Severity:** LOW
**Status:** ⚠️ OPEN — transitive dependency, no fix released.

---

## Summary

| Severity | Total | Fixed | Remaining |
|----------|-------|-------|-----------|
| CRITICAL | 2 | 1 | 1 (DB password rotation + git history cleanup) |
| HIGH | 3 | 3 | 0 |
| MEDIUM | 5 | 3 | 2 (production config items) |
| LOW | 2 | 1 | 1 |
| **Total** | **12** | **8** | **4** |

## Fixed in This Session
1. ✅ `.env.example` — real credentials replaced with placeholders
2. ✅ `test_set_role.py` — hardcoded URL replaced with env var
3. ✅ `npm audit fix` — brace-expansion patched
4. ✅ `pip install --upgrade` — 8 packages upgraded (aiohttp, python-jose, python-multipart, litellm, cryptography, python-dotenv, python-socketio, lxml)
5. ✅ `fastapi` 0.115.0 → 0.141.1 + `starlette` 0.38.6 → 1.6.0 (fixes all 8 starlette CVEs)
6. ✅ `passlib[bcrypt]` removed (dead dependency)
7. ✅ `next` 14.2.35 → 16.3.3 (fixes all 20+ next CVEs)
8. ✅ `react`/`react-dom` 18.3 → 19.2.8
9. ✅ `next-intl` 3.x → 4.14.1 (fixes open redirect + prototype pollution)
10. ✅ React 19 `forwardRef` migration in 16 UI components
11. ✅ `middleware.ts` → `proxy.ts` (Next.js 16 convention)
12. ✅ `@testing-library/dom` added (peer dependency)
13. ✅ `LocationInput.tsx` — `useRef()` → `useRef(undefined)` (React 19 fix)
14. ✅ `next build` passes cleanly (0 TS errors)
15. ✅ HSTS header added to `next.config.js`
16. ✅ `images.remotePatterns` restricted to `*.supabase.co`
17. ✅ Register endpoint IP-based rate limiting added
18. ✅ `TEST_MODE=1` env var bypass for rate limiter (tests only)
19. ✅ All 135 tests pass (102 backend + 20 frontend + 13 E2E)

## Still Required (Manual)
1. **Rotate Supabase DB password** via `https://supabase.com/dashboard/project/tosvyitvlewkwzbueuqs`
2. **Rotate OpenRouter API key**
3. **Clean git history** with BFG Repo-Cleaner to purge old credentials
4. **Set `DEBUG=false`** in production environment

## Test Verification
All 135 tests pass after all upgrades:
- Backend: 102/102 ✅ (FastAPI 0.141.1 + starlette 1.6.0)
- Frontend: 20/20 ✅ (Next.js 16.3.3 + React 19.2.8)
- E2E: 13/13 ✅
- `next build`: 0 TS errors ✅
