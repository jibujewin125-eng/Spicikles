"""Notifications REST API.

Endpoints:
  GET  /notifications              — paginated list (cursor-based)
  GET  /notifications/unread-count — badge count
  PATCH /notifications/{id}/read   — mark single read
  PATCH /notifications/read-all    — mark all read
  DELETE /notifications/{id}       — delete single
  DELETE /notifications            — delete all of the signed-in account's
  GET  /notifications/preferences  — get preferences
  PATCH /notifications/preferences — update preferences
  POST /notifications/cleanup      — admin: delete old notifications
"""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import (
    AdminContext,
    get_current_user,
    require_permission,
)
from app.core.permissions import NOTIFICATIONS_MANAGE
from app.models import Notification, NotificationPreference, User
from app.schemas import NotificationPreferenceUpdate
from app.services.notification_service import notification_to_dict

router = APIRouter(prefix="/notifications", tags=["notifications"])


# ── List notifications (cursor-based pagination) ────────────────────────────


@router.get("")
async def list_notifications(
    limit: int = Query(20, ge=1, le=50),
    before: str | None = Query(
        None, description="ISO timestamp cursor — fetch notifications older than this"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(limit + 1)  # fetch one extra to detect has_more
    )

    if before:
        try:
            cursor_dt = datetime.fromisoformat(before.replace("Z", "+00:00"))
            query = query.where(Notification.created_at < cursor_dt)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"detail": "Invalid cursor format", "code": "INVALID_CURSOR"},
            ) from exc

    result = await db.execute(query)
    notifications = list(result.scalars().all())

    has_more = len(notifications) > limit
    if has_more:
        notifications = notifications[:limit]

    return {
        "notifications": [notification_to_dict(n) for n in notifications],
        "has_more": has_more,
    }


# ── Unread count ─────────────────────────────────────────────────────────────


@router.get("/unread-count")
async def unread_count(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id,
            Notification.is_read == False,  # noqa: E712
        )
    )
    count = result.scalar() or 0
    return {"count": count}


# ── Mark single as read ──────────────────────────────────────────────────────


@router.patch("/{notification_id}/read")
async def mark_read(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        nid = uuid.UUID(notification_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid notification ID", "code": "INVALID_ID"},
        ) from exc

    result = await db.execute(
        select(Notification).where(
            Notification.id == nid,
            Notification.user_id == current_user.id,
        )
    )
    notification = result.scalar_one_or_none()
    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "Notification not found",
                "code": "NOTIFICATION_NOT_FOUND",
            },
        )

    if not notification.is_read:
        notification.is_read = True
        await db.commit()

    return {"status": "read"}


# ── Mark all as read ─────────────────────────────────────────────────────────


@router.patch("/read-all")
async def mark_all_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (
        update(Notification)
        .where(
            Notification.user_id == current_user.id,
            Notification.is_read == False,  # noqa: E712
        )
        .values(is_read=True)
    )
    result = await db.execute(stmt)
    await db.commit()
    return {"updated": result.rowcount}


# ── Delete single notification ───────────────────────────────────────────────


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        nid = uuid.UUID(notification_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid notification ID", "code": "INVALID_ID"},
        ) from exc

    result = await db.execute(
        select(Notification).where(
            Notification.id == nid,
            Notification.user_id == current_user.id,
        )
    )
    notification = result.scalar_one_or_none()
    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "Notification not found",
                "code": "NOTIFICATION_NOT_FOUND",
            },
        )

    await db.delete(notification)
    await db.commit()
    return {"status": "deleted"}


# ── Delete every notification of the signed-in account ─────────────────────


@router.delete("")
async def clear_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove every notification belonging to the signed-in account.

    A trader accumulates notifications from the farmers who bid on their
    listings and from the platform, and the single delete made clearing
    them a click per row. This is the same thing in one click, and it
    touches nobody else's notifications.
    """
    result = await db.execute(
        delete(Notification).where(Notification.user_id == current_user.id)
    )
    await db.commit()
    return {"status": "cleared", "deleted": result.rowcount}


# ── Preferences ──────────────────────────────────────────────────────────────


@router.get("/preferences")
async def get_preferences(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(NotificationPreference).where(
            NotificationPreference.user_id == current_user.id
        )
    )
    pref = result.scalar_one_or_none()

    if not pref:
        # Return defaults — don't create a row until user explicitly updates
        return {
            "push_enabled": True,
            "email_enabled": True,
            "sound_enabled": True,
            "quiet_hours_start": None,
            "quiet_hours_end": None,
            "per_type": {},
        }

    return {
        "push_enabled": pref.push_enabled,
        "email_enabled": pref.email_enabled,
        "sound_enabled": pref.sound_enabled,
        "quiet_hours_start": str(pref.quiet_hours_start)
        if pref.quiet_hours_start
        else None,
        "quiet_hours_end": str(pref.quiet_hours_end) if pref.quiet_hours_end else None,
        "per_type": pref.per_type if pref.per_type else {},
    }


@router.patch("/preferences")
async def update_preferences(
    body: NotificationPreferenceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(NotificationPreference).where(
            NotificationPreference.user_id == current_user.id
        )
    )
    pref = result.scalar_one_or_none()

    if not pref:
        pref = NotificationPreference(user_id=current_user.id)
        db.add(pref)

    update_data = body.model_dump(exclude_unset=True)
    for field in ("push_enabled", "email_enabled", "sound_enabled"):
        if field in update_data:
            setattr(pref, field, update_data[field])

    for field in ("quiet_hours_start", "quiet_hours_end"):
        if field in update_data:
            value = update_data[field]
            if value is None:
                setattr(pref, field, None)
            else:
                from datetime import time

                try:
                    parts = value.split(":")
                    setattr(pref, field, time(int(parts[0]), int(parts[1])))
                except (ValueError, IndexError) as exc:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail={
                            "detail": f"Invalid time format for {field}. Use HH:MM",
                            "code": "INVALID_TIME",
                        },
                    ) from exc

    if "per_type" in update_data and update_data["per_type"] is not None:
        existing = pref.per_type if pref.per_type else {}
        existing.update(update_data["per_type"])
        pref.per_type = existing

    await db.commit()
    return {"status": "updated"}


# ── Admin: cleanup old notifications ─────────────────────────────────────────


@router.post("/cleanup")
async def cleanup_old_notifications(
    days: int = Query(90, ge=7, le=365),
    confirm: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    from datetime import timedelta

    from app.services import audit as audit_service

    # F-08: role-only guard replaced with assignment-backed permission, plus
    # explicit confirmation and audit trail for an irreversible bulk delete.
    if not confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "Pass confirm=true to delete old notifications.",
                "code": "CONFIRM_REQUIRED",
            },
        )
    cutoff = datetime.now(UTC) - timedelta(days=days)
    stmt = delete(Notification).where(Notification.created_at < cutoff)
    result = await db.execute(stmt)
    deleted = result.rowcount or 0
    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="notifications.cleanup",
        entity_type="notification",
        entity_id=None,
        reason=f"Cleanup notifications older than {days} days",
        context={"days": days, "deleted": deleted},
    )
    await db.commit()
    return {"deleted": deleted, "older_than_days": days}
