# Secure password recovery (Spicikles)

This document covers the self-service forgot-password / reset-password flow.
It uses the existing custom FastAPI authentication (bcrypt + HS256 JWTs in
HttpOnly cookies) and PostgreSQL. Supabase Auth is **not** used, and no new
personal information is collected: a registered email address is the only
identifier required.

## API endpoints

### `POST /api/auth/forgot-password`

Request: `{ "email": "user@example.com" }`

Response: always `200` with

```text
We've received your request. If an account exists with this email address, you'll receive a password reset link shortly.
```

The same body, status and generic wording are used for registered and unknown
addresses. A reset token is generated server-side only when the account
exists; its SHA-256 digest, expiry and user ID are stored in
`password_reset_tokens`. The original token is emailed via Resend as a
**background task**, so the response time does not depend on the mail API.
Mail failures never change the response.

Rate limits (Redis shared when available, per-process fallback): 20 requests
per IP and 10 per normalized email address per hour.

### `POST /api/auth/reset-password`

Request:

```json
{
  "token": "RESET_TOKEN",
  "new_password": "NEW_PASSWORD",
  "confirm_password": "NEW_PASSWORD"
}
```

Success: `200` with a generic message. Authentication cookies are cleared.

Failures use a uniform `400 INVALID_OR_EXPIRED_TOKEN` for an unknown, expired
or already-consumed token — the caller cannot distinguish the reasons.
`PASSWORD_MISMATCH`, `PASSWORD_UNCHANGED`, schema validation errors (`422`) and
`429 RATE_LIMITED` have their own stable codes. Rate limits: 10 attempts per
IP and 5 per token digest per 15 minutes.

The endpoint locks the token row (`SELECT ... FOR UPDATE`), re-checks it in a
conditional `UPDATE ... WHERE used_at IS NULL AND expires_at > now()
RETURNING id`, updates the bcrypt hash and `password_changed_at`, bumps
`users.token_version`, revokes all `active_sessions`, invalidates every other
outstanding token for that user, and commits atomically. A concurrent second
request cannot consume the same token.

## Database change

Migration: `backend/alembic/versions/b1f6e2d9c4a7_010_password_reset.py`
(down revision `a1b2c3d4e5f6`). It creates `password_reset_tokens`:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users.id ON DELETE CASCADE` | indexed |
| `token_hash` | `VARCHAR(64)` | SHA-256 hex, UNIQUE, indexed |
| `expires_at` | `TIMESTAMPTZ` | 20 minutes after issue, indexed |
| `used_at` | `TIMESTAMPTZ NULL` | set on consumption |
| `created_at` | `TIMESTAMPTZ` | server default |

Indexes: unique `uq_password_reset_token_hash`, `ix_password_reset_tokens_token_hash`,
`ix_password_reset_tokens_expires_at`, composite `ix_password_reset_user_unused`.
The table follows the project's server-only posture: `REVOKE` from
`anon`/`authenticated`, `ENABLE` + `FORCE ROW LEVEL SECURITY` with no policies.
The application connects with a `BYPASSRLS` (or superuser) role and sets RLS
claims in `get_db`; a plain table owner is still denied under FORCE RLS.
Downgrading the revision drops the table and all live reset tokens.

Apply with:

```powershell
cd backend
& '.\venv\Scripts\python.exe' -m alembic current
& '.\venv\Scripts\python.exe' -m alembic upgrade head
```

See `MIGRATION_RUNBOOK.md` for the read-only checks and production procedure.

## Environment variables (backend only)

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Send-scoped Resend key. Secret; never `NEXT_PUBLIC_*`, never committed or logged. |
| `EMAIL_FROM` | Verified sender. `onboarding@resend.dev` is acceptable for local testing only; production must use a verified domain, e.g. `Spicikles <security@your-verified-domain.com>`. |
| `FRONTEND_BASE_URL` | Trusted origin used to build reset links. Must be absolute http(s), no credentials or fragment. Local dev: `http://localhost:6174`; production: the real frontend origin. Falls back to `FRONTEND_URL` when unset. |
| `PASSWORD_RESET_TTL_MINUTES` | Token lifetime, default `20`. |

Add these to `backend/.env` for local development (git-ignored) and to the
**backend** Render service's environment settings for deployment. Use a
separate, minimum-permission key per environment. When the key is missing the
endpoint still returns the generic response and logs a warning — recovery will
silently not deliver mail, so treat this as a deployment failure to check.

## Resend integration

`backend/app/services/resend_email_service.py` uses the official Python SDK's
async transport:

```python
resend.api_key = settings.resend_api_key
resend.default_async_http_client = resend.HTTPXClient(timeout=10)
await resend.Emails.send_async(params)
```

`requirements.txt` pins `resend[async]==2.56.2`. The HTML template is in
`backend/app/services/password_reset_service.py` (white background, #22C55E
accent, responsive table layout). The reset URL is HTML-escaped before being
placed in the `href`. Neither the token, the URL, the recipient nor the API key
is logged; only the exception class name is recorded on delivery failure.

## Workflow and frontend

1. Login or registration page → **Forgot password?** → `/{locale}/forgot-password`.
2. User submits their registered email; the generic confirmation is always shown.
3. Resend delivers a link to `/{locale}/reset-password#token=...`. The token is
   in the URL **fragment**, which browsers never send in requests or Referer
   headers.
4. The reset page reads the fragment on mount and immediately removes it with
   `history.replaceState`. No `localStorage`/`sessionStorage`, no analytics,
   no query string, no network call merely from opening the page.
5. Only the validated `POST /auth/reset-password` consumes the token.
6. Session revocation uses the existing `token_version` check in
   `get_current_user` and `active_sessions` refresh revocation: already-issued
   JWTs are rejected on their next request; refresh tokens cannot be rotated.

Two-factor authentication is unchanged: after a password reset a 2FA account
still has to complete its second factor. Loss of the second factor still uses
the existing admin-assisted recovery flow.

## Security mechanisms

- `secrets.token_urlsafe(32)` (256-bit), SHA-256 at rest, unique token digest.
- 20-minute expiry, single-use, replay/race protection by row lock + conditional update.
- Generic responses and uniform invalid-token errors; no account enumeration.
- Redis-backed rate limits with per-process fallback.
- Existing bcrypt hashing and 8–128 character policy; new password cannot equal current.
- Atomic password update + `token_version` bump + all-session revocation + cookie clearing.
- Backend-only API key, trusted configured reset origin, escaped email template,
  bounded async mail transport.
- Global `Referrer-Policy: strict-origin-when-cross-origin` (CSP also set) and
  fragment-only token delivery; fragments are never included in Referer headers.

Deployment fact to verify: IP-based limits use `request.client.host`. Behind the
Cloudflare Worker → Render path this may be the proxy's address, which would
collapse all clients into one bucket, or a spoofable forwarded header may be
trusted. Confirm the deployed topology and, if needed, run uvicorn with
`--proxy-headers --forwarded-allow-ips=<edge ranges>` and derive the limit key
from the trusted forwarded address. Redis makes the remaining buckets shared
across instances; without it the fallback is per-process only.

## Testing

```powershell
cd backend
& '.\venv\Scripts\python.exe' -m pytest tests/test_password_reset.py tests/test_password_reset_sqlite.py -v
```

The offline suite mocks email delivery and asserts hash-only storage, generic
responses, invalid/expired/consumed/racing tokens, password policy, session
revocation, no token in logs or responses, and Redis-backed rate limits. The
SQLite integration suite uses a real database session to verify storage,
replay protection, invalidation of sibling tokens and session revocation. It
does not emulate PostgreSQL row locks; the guarded live-DB suite remains the
place for multi-connection lock contention.

Frontend:

```powershell
cd frontend
npm test -- --run __tests__/password-reset.test.tsx
npm run lint
npm run build
```

Never point automated tests at a shared or production database, and never send
real password-reset emails to arbitrary addresses.
