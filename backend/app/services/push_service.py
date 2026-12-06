"""Web Push delivery via VAPID (separate from Resend).

Only endpoint and encryption keys are used; notification payloads never
contain conversation content or authentication secrets. Expired/invalid
subscriptions are removed so the table stays clean.
"""

import asyncio
import ipaddress
import json
import logging
import socket
from datetime import UTC, datetime
from urllib.parse import urlparse
from uuid import UUID

from pywebpush import WebPushException, webpush_async
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import NotificationPreference, PushSubscription

logger = logging.getLogger("spicikles.push")


def validate_push_endpoint(endpoint: str) -> bool:
    """Only https public hosts may be used as push endpoints (SSRF guard)."""
    try:
        parsed = urlparse(endpoint)
    except ValueError:
        return False
    if (
        parsed.scheme != "https"
        or not parsed.netloc
        or parsed.username
        or parsed.password
    ):
        return False
    host = parsed.hostname
    if not host or host.lower() in ("localhost", "localhost.localdomain"):
        return False
    try:
        ipaddress.ip_address(host)  # any literal IP is refused
        return False
    except ValueError:
        return True


def _host_is_public(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    except (socket.gaierror, OSError):
        return False
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            continue
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False
    return True


async def validate_push_endpoint_host(endpoint: str) -> bool:
    """Also resolve DNS so a public-looking name cannot point at an internal IP."""
    if not validate_push_endpoint(endpoint):
        return False
    host = urlparse(endpoint).hostname or ""
    return await asyncio.to_thread(_host_is_public, host)


async def register_subscription(
    db: AsyncSession,
    *,
    user_id: UUID,
    endpoint: str,
    p256dh: str,
    auth: str,
    user_agent: str | None = None,
) -> PushSubscription:
    """Create or refresh a subscription for this device."""
    if not await validate_push_endpoint_host(endpoint):
        raise ValueError("Invalid push endpoint")
    result = await db.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == user_id,
            PushSubscription.endpoint == endpoint,
        )
    )
    sub = result.scalar_one_or_none()
    if sub is None:
        sub = PushSubscription(
            user_id=user_id, endpoint=endpoint, p256dh=p256dh, auth=auth
        )
        db.add(sub)
    else:
        sub.p256dh = p256dh
        sub.auth = auth
    sub.user_agent = (user_agent or "")[:400]
    sub.last_used_at = None
    await db.flush()
    return sub


async def unregister_subscription(
    db: AsyncSession, *, user_id: UUID, endpoint: str
) -> bool:
    result = await db.execute(
        delete(PushSubscription).where(
            PushSubscription.user_id == user_id,
            PushSubscription.endpoint == endpoint,
        )
    )
    await db.flush()
    return bool(result.rowcount)


async def _deliver(db: AsyncSession, sub: PushSubscription, payload: dict) -> bool:
    try:
        await webpush_async(
            subscription_info={
                "endpoint": sub.endpoint,
                "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
            },
            data=json.dumps(payload),
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_subject},
            timeout=10,
        )
        sub.last_used_at = datetime.now(UTC)
        await db.flush()
        return True
    except WebPushException as exc:
        code = exc.status_code
        if code in (404, 410):
            await db.execute(
                delete(PushSubscription).where(PushSubscription.id == sub.id)
            )
            await db.flush()
            logger.info("Removed expired push subscription (%s)", code)
        else:
            logger.warning("Push delivery failed (%s)", code)
        return False
    except Exception as exc:  # noqa: BLE001 — transport errors are heterogeneous
        logger.warning("Push delivery failed (%s)", type(exc).__name__)
        return False


async def can_push(
    db: AsyncSession, user_id: UUID, notification_type: str | None = None
) -> bool:
    """True only when push is configured and the user has not disabled it."""
    if not settings.vapid_private_key or not settings.vapid_public_key:
        return False
    pref = (
        await db.execute(
            select(NotificationPreference).where(
                NotificationPreference.user_id == user_id
            )
        )
    ).scalar_one_or_none()
    if pref is None:
        return True
    if not pref.push_enabled:
        return False
    per_type = pref.per_type or {}
    return not (notification_type and per_type.get(notification_type, True) is False)


async def send_push_to_user(
    db: AsyncSession,
    *,
    user_id: UUID,
    title: str,
    body: str,
    url: str | None = None,
    notification_type: str | None = None,
) -> bool:
    """Send to every device of a user. Returns True if any delivery succeeded."""
    if not await can_push(db, user_id, notification_type):
        logger.warning("Push notification skipped (unconfigured or disabled)")
        return False
    result = await db.execute(
        select(PushSubscription).where(PushSubscription.user_id == user_id)
    )
    payload = {"title": title, "body": body, "url": url or "/"}
    succeeded = False
    for sub in result.scalars().all():
        if await _deliver(db, sub, payload):
            succeeded = True
    return succeeded
