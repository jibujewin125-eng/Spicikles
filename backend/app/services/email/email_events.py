"""Resend webhook verification and event processing.

Signature verification uses Svix (the method Resend documents). Event
processing is idempotent by ``resend_event_id`` and never trusts a client
request to declare delivery.
"""

import logging
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from svix.webhooks import Webhook

from app.core.config import settings
from app.models import AdminAlert, EmailLog
from app.services.email.email_tracking import record_email_event

logger = logging.getLogger("spicikles.email")

# Resend event type -> internal status. Only these are acted on.
_EVENT_STATUS = {
    "email.sent": "sent",
    "email.delivered": "delivered",
    "email.delivery_delayed": "delivery_delayed",
    "email.bounced": "bounced",
    "email.complained": "complained",
    "email.failed": "failed",
}

# Terminal/later states must never be overwritten by a delayed earlier event.
_STATUS_RANK = {
    "queued": 0,
    "sending": 1,
    "sent": 2,
    "delivery_delayed": 3,
    "delivered": 4,
    "bounced": 4,
    "complained": 4,
    "failed": 4,
}

_SAFE_METADATA_KEYS = ("message_id", "bounce", "tags")


class WebhookVerificationErrorLocal(Exception):
    """Raised when the webhook signature is invalid or missing."""


def verify_webhook(payload: bytes, headers: Mapping[str, str]) -> dict[str, Any]:
    """Verify the Svix signature and return the parsed event payload."""
    if not settings.resend_webhook_secret:
        raise WebhookVerificationErrorLocal("Webhook secret is not configured")
    try:
        verified = Webhook(settings.resend_webhook_secret).verify(
            payload.decode("utf-8"),
            {
                "svix-id": headers.get("svix-id", ""),
                "svix-timestamp": headers.get("svix-timestamp", ""),
                "svix-signature": headers.get("svix-signature", ""),
            },
        )
    except Exception as exc:  # noqa: BLE001 — svix raises several error types
        # Never include the payload or signature in the error.
        raise WebhookVerificationErrorLocal(type(exc).__name__) from None
    if not isinstance(verified, dict):
        raise WebhookVerificationErrorLocal("Invalid payload shape")
    return verified


def _safe_metadata(data: dict[str, Any]) -> dict[str, Any]:
    """Keep only allowlisted, non-sensitive fields from the provider payload."""
    result: dict[str, Any] = {}
    for key in _SAFE_METADATA_KEYS:
        if key in data and data[key] is not None:
            result[key] = data[key]
    return result


async def process_webhook_event(
    db: AsyncSession, payload: dict[str, Any], event_id: str | None = None
) -> bool:
    """Persist one verified event. Returns False for duplicate/unknown events."""
    event_type = payload.get("type")
    if event_type not in _EVENT_STATUS:
        return False
    data = payload.get("data") or {}
    if not isinstance(data, dict):
        return False

    email_id = data.get("email_id")
    event_id = event_id or payload.get("svix_id") or payload.get("id")
    if not email_id:
        return False

    result = await db.execute(
        select(EmailLog).where(EmailLog.resend_email_id == email_id)
    )
    log = result.scalar_one_or_none()

    created_raw = payload.get("created_at")
    try:
        if isinstance(created_raw, (int, float)):
            event_time = datetime.fromtimestamp(created_raw, UTC)
        elif created_raw:
            event_time = datetime.fromisoformat(str(created_raw).replace("Z", "+00:00"))
        else:
            event_time = datetime.now(UTC)
    except (ValueError, TypeError, OverflowError):
        event_time = datetime.now(UTC)
    if event_time.tzinfo is None:
        event_time = event_time.replace(tzinfo=UTC)

    # Unknown email IDs are recorded as events only if we have a log to attach
    # to; otherwise ignore safely (never guess a recipient).
    if log is None:
        logger.warning("Webhook for unknown Resend email id ignored")
        return False

    event = await record_email_event(
        db,
        email_log_id=log.id,
        resend_event_id=str(event_id) if event_id else None,
        event_type=event_type,
        event_timestamp=event_time,
        safe_metadata=_safe_metadata(data),
    )
    if event is None:
        return False  # duplicate delivery

    new_status = _EVENT_STATUS[event_type]
    terminal = {"bounced", "complained", "failed"}
    if log.status not in terminal:
        log.status = new_status
    log.last_updated_at = datetime.now(UTC)
    if event_type == "email.delivered" and log.delivered_at is None:
        log.delivered_at = event_time

    if event_type in ("email.bounced", "email.complained", "email.failed"):
        dedupe_key = f"email:{event_type}:{email_id}"
        existing = (
            await db.execute(
                select(AdminAlert).where(AdminAlert.dedupe_key == dedupe_key)
            )
        ).scalar_one_or_none()
        alert = (
            None
            if existing
            else AdminAlert(
                alert_type=f"email_{event_type.split('.')[-1]}",
                severity="high" if event_type == "email.complained" else "medium",
                title=f"Email {event_type.split('.')[-1]}",
                body=f"An email of type {log.email_type} was {event_type.split('.')[-1]}.",
                dedupe_key=dedupe_key,
                related_entity_type="email_log",
                related_entity_id=str(log.id),
            )
        )
        if alert is not None:
            db.add(alert)
            await db.flush()

    await db.flush()
    return True
