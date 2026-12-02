"""Durable notification outbox with bounded retries.

Business transactions write jobs here in the same commit. A scheduler (or a
one-off manual run) calls :func:`process_outbox`. Failed jobs retry with
exponential backoff and jitter; permanent failures go to a dead-letter state.
"""

import logging
import random
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import NotificationLog, NotificationOutbox
from app.services.email.email_service import email_allowed, send_email

logger = logging.getLogger("spicikles.email")


async def enqueue(
    db: AsyncSession,
    *,
    channel: str,
    notification_type: str,
    payload: dict[str, Any],
    idempotency_key: str,
    user_id: UUID | None = None,
) -> NotificationOutbox | None:
    """Insert a job unless the idempotency key already exists."""
    existing = await db.execute(
        select(NotificationOutbox).where(
            NotificationOutbox.idempotency_key == idempotency_key
        )
    )
    if existing.scalar_one_or_none():
        return None
    job = NotificationOutbox(
        user_id=user_id,
        channel=channel,
        notification_type=notification_type,
        payload=payload,
        idempotency_key=idempotency_key,
        status="pending",
        max_attempts=settings.email_queue_max_retries,
    )
    db.add(job)
    await db.flush()
    return job


def _next_delay(attempts: int) -> timedelta:
    base = settings.email_queue_base_delay_seconds
    delay = base * (2 ** max(0, attempts - 1))
    return timedelta(seconds=delay + random.uniform(0, delay * 0.25))


async def _dispatch(db: AsyncSession, job: NotificationOutbox) -> bool:
    payload = job.payload or {}
    if job.channel == "email":
        # A disabled category is a successful skip, not a failed delivery.
        if not await email_allowed(db, job.user_id, job.notification_type):
            return True
        return await send_email(
            db,
            recipient=payload["recipient"],
            subject=payload["subject"],
            template_name=payload["template_name"],
            context=payload.get("context", {}),
            email_type=job.notification_type,
            from_email=payload.get("from_email"),
            user_id=job.user_id,
            related_entity_type=payload.get("related_entity_type"),
            related_entity_id=payload.get("related_entity_id"),
            idempotency_key=job.idempotency_key,
        )
    if job.channel == "push":
        from app.services.push_service import can_push, send_push_to_user

        # Disabled push / unconfigured VAPID is a deliberate skip, not failure.
        if not await can_push(db, job.user_id, job.notification_type):
            return True
        return await send_push_to_user(
            db,
            user_id=job.user_id,
            title=payload["title"],
            body=payload["body"],
            url=payload.get("url"),
            notification_type=job.notification_type,
        )
    if job.channel == "in_app":
        from app.services.notification_service import NotificationService

        await NotificationService(db).create_and_notify(
            user_id=job.user_id,
            type=job.notification_type,
            title=payload["title"],
            body=payload["body"],
            metadata=payload.get("metadata"),
        )
        return True
    logger.warning("Unknown outbox channel %s", job.channel)
    return False


async def process_outbox(db: AsyncSession, batch_size: int | None = None) -> int:
    """Process a bounded batch of due jobs. Returns the number processed."""
    size = batch_size or settings.email_queue_batch_size
    now = datetime.now(UTC)
    result = await db.execute(
        select(NotificationOutbox)
        .where(
            NotificationOutbox.status == "pending",
            (NotificationOutbox.next_retry_at.is_(None))
            | (NotificationOutbox.next_retry_at <= now),
        )
        .order_by(NotificationOutbox.created_at)
        .limit(size)
        .with_for_update(skip_locked=True)
    )
    jobs = list(result.scalars().all())
    processed = 0

    for job in jobs:
        try:
            success = await _dispatch(db, job)
        except Exception as exc:  # noqa: BLE001 — provider/runtime errors
            success = False
            job.error_message = type(exc).__name__
            logger.error("Outbox job %s failed (%s)", job.id, type(exc).__name__)

        if success:
            job.status = "sent"
            job.sent_at = datetime.now(UTC)
            db.add(
                NotificationLog(
                    user_id=job.user_id,
                    notification_type=job.notification_type,
                    channel=job.channel,
                    status="sent",
                    delivered_at=datetime.now(UTC),
                )
            )
        else:
            job.attempts += 1
            if job.attempts >= job.max_attempts:
                job.status = "dead_letter"
                job.next_retry_at = None
            else:
                job.next_retry_at = datetime.now(UTC) + _next_delay(job.attempts)
        processed += 1

    await db.flush()
    return processed
