"""Safe email-log persistence.

Only provider identifiers, statuses and redacted error text are stored.
No token, reset link, OTP or raw exception payload is ever written here.
"""

import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EmailEvent, EmailLog

_URL_RE = re.compile(r"https?://\S+")
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def safe_error(exc: BaseException) -> tuple[str, str]:
    """Return ``(error_code, safe_message)`` with URLs/emails stripped."""
    code = type(exc).__name__[:50]
    message = str(exc)
    message = _URL_RE.sub("[url]", message)
    message = _EMAIL_RE.sub("[email]", message)
    return code, message[:500]


async def create_email_log(
    db: AsyncSession,
    *,
    recipient_email: str,
    sender_email: str,
    email_type: str,
    subject: str,
    user_id: Any | None = None,
    related_entity_type: str | None = None,
    related_entity_id: str | None = None,
) -> EmailLog:
    log = EmailLog(
        user_id=user_id,
        recipient_email=recipient_email,
        sender_email=sender_email,
        email_type=email_type,
        subject=subject,
        status="queued",
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
    )
    db.add(log)
    await db.flush()
    return log


async def mark_accepted(
    db: AsyncSession, log: EmailLog, resend_email_id: str | None
) -> None:
    """Resend accepted the request — NOT proof of delivery."""
    log.status = "sent"
    log.resend_email_id = resend_email_id
    log.sent_at = datetime.now(UTC)
    log.last_updated_at = datetime.now(UTC)
    await db.flush()


async def mark_failed(db: AsyncSession, log: EmailLog, exc: BaseException) -> None:
    code, message = safe_error(exc)
    log.status = "failed"
    log.error_code = code
    log.safe_error_message = message
    log.last_updated_at = datetime.now(UTC)
    await db.flush()


async def record_email_event(
    db: AsyncSession,
    *,
    email_log_id: Any,
    resend_event_id: str | None,
    event_type: str,
    event_timestamp: datetime,
    safe_metadata: dict | None = None,
) -> EmailEvent | None:
    """Idempotently record one webhook event by its Resend event id."""
    if resend_event_id:
        from sqlalchemy import select

        existing = await db.execute(
            select(EmailEvent).where(EmailEvent.resend_event_id == resend_event_id)
        )
        if existing.scalar_one_or_none():
            return None
    event = EmailEvent(
        email_log_id=email_log_id,
        resend_event_id=resend_event_id,
        event_type=event_type,
        event_timestamp=event_timestamp,
        safe_event_metadata=safe_metadata or {},
    )
    db.add(event)
    await db.flush()
    return event
