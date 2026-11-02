"""Notification service — single source of truth for creating notifications + socket emit.

All business logic for *what* notifications to create lives here.
Routers call NotificationService.create_and_notify() instead of inlining notification logic.
"""

import logging
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Notification
from app.services.socket_service import notify_user

logger = logging.getLogger("spicikles.notification")


def notification_to_dict(notification: Notification) -> dict:
    """Convert a Notification ORM object to a dict for socket emit / API response."""
    meta = notification.metadata_
    if meta is None:
        meta = {}
    return {
        "id": str(notification.id),
        "type": notification.type,
        "title": notification.title,
        "body": notification.body,
        "metadata": meta,
        "is_read": notification.is_read,
        "created_at": str(notification.created_at)
        if notification.created_at is not None
        else None,
    }


class NotificationService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_and_notify(
        self,
        user_id: UUID,
        type: str,
        title: str,
        body: str,
        metadata: dict | None = None,
    ) -> Notification:
        """Create a notification record in DB and emit it via Socket.IO.

        If the socket emit fails, the notification is still persisted.
        """
        notification = Notification(
            user_id=user_id,
            type=type,
            title=title,
            body=body,
            metadata_=metadata or {},
        )
        self.db.add(notification)
        await self.db.commit()
        await self.db.refresh(notification)

        # Emit via Socket.IO — best effort, don't crash the endpoint if socket is down
        try:
            notification_data = notification_to_dict(notification)
            await notify_user(notification.user_id, notification_data)
        except Exception as exc:  # noqa: BLE001 — Socket.IO emit best-effort:
            # heterogeneous network/runtime errors should not abort notification.
            logger.warning(
                f"Failed to emit notification {notification.id} via socket: {exc}"
            )

        return notification
