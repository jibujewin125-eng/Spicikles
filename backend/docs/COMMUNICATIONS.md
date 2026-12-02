# Communication infrastructure (email + Web Push)

Centralized transactional email and Web Push for Spicikles. Resend is the only
email provider; Web Push uses VAPID. No marketing/newsletter functionality is
included. Supabase Auth and the existing JWT/cookie authentication are unchanged.

## What is implemented

- One Resend client (`app/services/email/resend_client.py`), used only through
  `app/services/email/email_service.py`.
- Jinja2 HTML + plain-text templates in `app/services/email/templates/`.
- Typed send helpers: verification, password reset, password changed, welcome,
  new bid, bid update, new message, support confirmation, admin alert, security alert.
- Delivery tracking via `email_logs` + `email_events`, driven by signed Resend webhooks.
- Category preferences via `email_preferences` (`/api/email/preferences`).
- Web Push subscriptions via VAPID (`/api/push/*`) and service worker `public/sw.js`.
- Durable `notification_outbox` with bounded exponential-backoff retries; a
  scheduler processes it every 30 seconds.
- Admin monitoring at `/admin/communications` and `/api/admin/communications/*`.
- In-app issue reports at `/api/reports`, visible to admins under communications.

## Database

Migration: `d4a7e9b2c6f1_011_email_infrastructure.py` (parent `b1f6e2d9c4a7`).
Tables: `email_logs`, `email_events`, `email_preferences`, `push_subscriptions`,
`notification_outbox`, `notification_logs`, `admin_alerts`, `issue_reports`.
All are server-only: `REVOKE` from `anon`/`authenticated`, `ENABLE` + `FORCE`
row-level security with no policies. The application role must have `BYPASSRLS`.

```powershell
cd backend
& '.\venv\Scripts\python.exe' -m alembic upgrade head
```

## Environment variables

Backend only — never `NEXT_PUBLIC_*`, never committed:

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Send-scoped Resend key |
| `EMAIL_FROM` | Default sender (local: `onboarding@resend.dev`) |
| `EMAIL_SUPPORT` / `EMAIL_CONTACT` / `EMAIL_SECURITY` | Verified sender identities |
| `RESEND_WEBHOOK_SECRET` | Svix signing secret for webhook verification |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Web Push |
| `EMAIL_QUEUE_BATCH_SIZE` / `EMAIL_QUEUE_MAX_RETRIES` / `EMAIL_QUEUE_BASE_DELAY_SECONDS` | Outbox tuning |

Frontend uses only the public VAPID key returned by `/api/push/vapid-public-key`.

## Resend configuration

1. Verify a sending domain in Resend and create the sender identities above.
2. Create a webhook in Resend pointing to `https://<backend>/api/webhooks/resend`
   and subscribe to `email.sent`, `email.delivered`, `email.delivery_delayed`,
   `email.bounced`, `email.complained`, `email.failed`.
3. Copy the webhook signing secret to `RESEND_WEBHOOK_SECRET`.
4. Webhook deliveries are verified with Svix and deduplicated by event id.
   API acceptance (`email.sent`) is **not** treated as delivery.

## Web Push configuration

Generate VAPID keys once and store both in the backend environment:

```bash
python -c "from vapid import Vapid; print(Vapid().generate())"
```

The browser requests the public key from the backend, asks for permission after
a user action, and registers the subscription via `/api/push/subscribe`. Invalid
(404/410) subscriptions are removed automatically.

## API endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET/PATCH | `/api/email/preferences` | user | Email category preferences |
| GET | `/api/email/logs` | user | Own email history |
| GET | `/api/email/logs/{id}/events` | user | Own delivery timeline |
| POST | `/api/webhooks/resend` | public, signed | Resend lifecycle events |
| GET | `/api/push/vapid-public-key` | public | VAPID public key |
| POST | `/api/push/subscribe` / `unsubscribe` | user | Manage subscriptions |
| POST/GET | `/api/reports` | user | Issue reports |
| GET | `/api/admin/communications/email/overview` | `notifications.manage` | Dashboard stats |
| GET | `/api/admin/communications/email/logs` | `notifications.manage` | Paginated logs |
| GET | `/api/admin/communications/email/logs/{id}/events` | `notifications.manage` | Event timeline |
| GET/PATCH | `/api/admin/communications/alerts` | `notifications.manage` | System alerts |
| GET/PATCH | `/api/admin/communications/issue-reports` | `reports.manage` | Issue reports |
| POST | `/api/admin/communications/outbox/process` | `notifications.manage` | Manual outbox run |

## Operational notes

- A provider outage never breaks a bid, registration or support submission:
  jobs commit with the business transaction and are retried asynchronously.
- Failed jobs retry up to `EMAIL_QUEUE_MAX_RETRIES` with exponential backoff and
  jitter, then move to `dead_letter`.
- No OTP, reset link, password or provider secret is ever logged or stored in an
  email log. Error text is redacted (URLs/emails replaced).
- Marketing push and promotional newsletters are intentionally absent.

## Known limitations

- "New bid received" email targeting requires a specific farmer recipient, but
  bids in the current schema are commodity-level, not tied to a single listing
  owner. Only the trader's bid-submission confirmation and real expression
  transitions (contacted/declined/transacted) generate mail.
- Web Push needs a browser with PushManager and a granted permission; in-app
  notifications remain the fallback.
- Production delivery reporting requires the Resend webhook to be configured.
