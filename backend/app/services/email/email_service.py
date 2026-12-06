"""Centralized transactional email dispatch.

Business modules call the typed ``send_*`` helpers below. This module is the
only place that renders templates, writes email logs and invokes the Resend
client. Provider outages never propagate into a marketplace operation.
"""

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import EmailPreference
from app.services.email.email_tracking import (
    create_email_log,
    mark_accepted,
    mark_failed,
)
from app.services.email.resend_client import get_resend_client
from app.services.email.templates import render_email

logger = logging.getLogger("spicikles.email")

# Categories a user may disable. Security/verification/password mail is
# intentionally absent — it is always delivered.
_PREFERENCE_BY_TYPE = {
    "welcome": "welcome_enabled",
    "new_bid": "bid_notifications_enabled",
    "bid_update": "bid_notifications_enabled",
    "new_message": "message_notifications_enabled",
    "admin_alert": "admin_announcements_enabled",
    "marketplace_update": "marketplace_updates_enabled",
}


async def email_allowed(db: AsyncSession, user_id: Any, email_type: str) -> bool:
    """Public check used by the outbox to skip disabled categories."""
    field = _PREFERENCE_BY_TYPE.get(email_type)
    if not field or not user_id:
        return True
    result = await db.execute(
        select(EmailPreference).where(EmailPreference.user_id == user_id)
    )
    pref = result.scalar_one_or_none()
    return True if pref is None else bool(getattr(pref, field))


async def send_email(
    db: AsyncSession,
    *,
    recipient: str,
    subject: str,
    template_name: str,
    context: dict[str, Any],
    email_type: str,
    from_email: str | None = None,
    tags: dict[str, str] | None = None,
    user_id: UUID | None = None,
    related_entity_type: str | None = None,
    related_entity_id: str | None = None,
    idempotency_key: str | None = None,
) -> bool:
    """Render, log and deliver one email. Returns True only if Resend accepted it."""
    if not await email_allowed(db, user_id, email_type):
        return False

    sender = from_email or settings.email_from
    html, text = await render_email(template_name, **context)
    log = await create_email_log(
        db,
        recipient_email=recipient,
        sender_email=sender,
        email_type=email_type,
        subject=subject,
        user_id=user_id,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
    )

    client = get_resend_client()
    if not client.available:
        log.error_code = "NOT_CONFIGURED"
        log.safe_error_message = "Resend API key is not configured"
        log.status = "failed"
        log.last_updated_at = datetime.now(UTC)
        await db.flush()
        logger.warning("Resend is not configured; %s email not sent", email_type)
        return False

    try:
        result = await client.send_async(
            from_email=sender,
            to=[recipient],
            subject=subject,
            html=html,
            text=text,
            tags=tags or {"category": email_type},
            idempotency_key=idempotency_key,
        )
        await mark_accepted(db, log, result.get("id"))
        return True
    except Exception as exc:  # noqa: BLE001 — provider errors are heterogeneous
        await mark_failed(db, log, exc)
        logger.error("Email delivery failed (%s, %s)", email_type, type(exc).__name__)
        return False


# ── Authentication / security (never preference-gated) ──────────────────────


async def send_verification_email(
    db: AsyncSession,
    *,
    recipient: str,
    otp: str,
    user_name: str,
    expiry_minutes: int = 5,
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject="Verify your Spicikles email",
        template_name="verification_otp",
        context={"otp": otp, "user_name": user_name, "expiry_minutes": expiry_minutes},
        email_type="verification",
        from_email=settings.email_security,
    )


async def send_password_reset_email(
    db: AsyncSession, *, recipient: str, reset_url: str, user_name: str = "there"
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject="Reset your Spicikles password",
        template_name="password_reset",
        context={"reset_url": reset_url, "user_name": user_name},
        email_type="password_reset",
        from_email=settings.email_security,
    )


async def send_password_changed_email(
    db: AsyncSession, *, recipient: str, user_name: str, user_id: UUID | None = None
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject="Your Spicikles password was changed",
        template_name="password_changed",
        context={"user_name": user_name, "changed_at": datetime.now(UTC).isoformat()},
        email_type="password_changed",
        from_email=settings.email_security,
        user_id=user_id,
    )


async def send_security_alert_email(
    db: AsyncSession,
    *,
    recipient: str,
    user_name: str,
    event_type: str,
    ip_address: str = "unknown",
    user_id: UUID | None = None,
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject="Spicikles account security notice",
        template_name="account_security",
        context={
            "user_name": user_name,
            "event_type": event_type,
            "event_time": datetime.now(UTC).isoformat(),
            "ip_address": ip_address,
        },
        email_type="security_alert",
        from_email=settings.email_security,
        user_id=user_id,
    )


# ── Transactional marketplace ───────────────────────────────────────────────


async def send_welcome_email(
    db: AsyncSession,
    *,
    recipient: str,
    user_name: str,
    role: str,
    user_id: UUID | None = None,
) -> bool:
    role_path = "portal" if role == "trader" else "dashboard"
    return await send_email(
        db,
        recipient=recipient,
        subject="Welcome to Spicikles",
        template_name="welcome",
        context={
            "user_name": user_name,
            "role": role,
            "dashboard_url": f"{settings.password_reset_base_url}/en/{role_path}",
        },
        email_type="welcome",
        user_id=user_id,
    )


async def send_new_bid_email(
    db: AsyncSession,
    *,
    recipient: str,
    user_name: str,
    commodity: str,
    price_per_kg: str,
    bid_url: str,
    user_id: UUID | None = None,
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject=f"New bid on your {commodity} listing",
        template_name="new_bid",
        context={
            "user_name": user_name,
            "commodity": commodity,
            "price_per_kg": price_per_kg,
            "bid_url": bid_url,
        },
        email_type="new_bid",
        user_id=user_id,
    )


async def send_bid_update_email(
    db: AsyncSession,
    *,
    recipient: str,
    user_name: str,
    commodity: str,
    price_per_kg: str,
    status: str,
    bid_url: str,
    user_id: UUID | None = None,
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject=f"Your bid on {commodity} was {status}",
        template_name="bid_update",
        context={
            "user_name": user_name,
            "commodity": commodity,
            "price_per_kg": price_per_kg,
            "status": status,
            "bid_url": bid_url,
        },
        email_type="bid_update",
        user_id=user_id,
    )


async def send_message_notification_email(
    db: AsyncSession,
    *,
    recipient: str,
    user_name: str,
    sender_name: str,
    preview: str,
    thread_url: str,
    user_id: UUID | None = None,
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject=f"New message from {sender_name}",
        template_name="new_message",
        context={
            "user_name": user_name,
            "sender_name": sender_name,
            "preview": preview[:200],
            "thread_url": thread_url,
        },
        email_type="new_message",
        user_id=user_id,
    )


async def send_support_confirmation_email(
    db: AsyncSession, *, recipient: str, user_name: str, ticket_id: str, topic: str
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject="We received your support request",
        template_name="support_confirmation",
        context={"user_name": user_name, "ticket_id": ticket_id, "topic": topic},
        email_type="support_confirmation",
        from_email=settings.email_support,
    )


async def send_admin_alert_email(
    db: AsyncSession, *, recipient: str, alert_type: str, severity: str, details: str
) -> bool:
    return await send_email(
        db,
        recipient=recipient,
        subject=f"[Spicikles] {alert_type} ({severity})",
        template_name="admin_alert",
        context={
            "alert_type": alert_type,
            "severity": severity,
            "details": details[:500],
            "admin_url": f"{settings.password_reset_base_url}/en/admin",
        },
        email_type="admin_alert",
        from_email=settings.email_support,
    )
