"""Authenticated email preferences and user-facing email history."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import EmailEvent, EmailLog, EmailPreference, User

router = APIRouter(prefix="/email", tags=["email"])


class EmailPreferenceUpdate(BaseModel):
    verification_enabled: bool | None = None
    welcome_enabled: bool | None = None
    bid_notifications_enabled: bool | None = None
    message_notifications_enabled: bool | None = None
    marketplace_updates_enabled: bool | None = None
    account_activity_enabled: bool | None = None
    admin_announcements_enabled: bool | None = None


class EmailLogOut(BaseModel):
    id: str
    email_type: str
    subject: str
    recipient_email: EmailStr
    status: str
    created_at: str
    sent_at: str | None = None
    delivered_at: str | None = None

    model_config = {"from_attributes": True}


_PREF_FIELDS = tuple(EmailPreferenceUpdate.model_fields.keys())


def _defaults() -> dict:
    return {field: True for field in _PREF_FIELDS}


@router.get("/preferences")
async def get_email_preferences(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(EmailPreference).where(EmailPreference.user_id == current_user.id)
    )
    pref = result.scalar_one_or_none()
    return {
        **_defaults(),
        **({f: getattr(pref, f) for f in _PREF_FIELDS} if pref else {}),
    }


@router.patch("/preferences")
async def update_email_preferences(
    body: EmailPreferenceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(EmailPreference).where(EmailPreference.user_id == current_user.id)
    )
    pref = result.scalar_one_or_none()
    if pref is None:
        pref = EmailPreference(user_id=current_user.id)
        db.add(pref)
    for field in _PREF_FIELDS:
        value = getattr(body, field)
        if value is not None:
            setattr(pref, field, value)
    await db.commit()
    return {"status": "updated"}


@router.get("/logs", response_model=list[EmailLogOut])
async def list_my_email_logs(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(EmailLog)
        .where(EmailLog.user_id == current_user.id)
        .order_by(EmailLog.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return result.scalars().all()


@router.get("/logs/{log_id}/events")
async def list_my_email_events(
    log_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    log = (
        await db.execute(
            select(EmailLog).where(
                EmailLog.id == log_id, EmailLog.user_id == current_user.id
            )
        )
    ).scalar_one_or_none()
    if log is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Email log not found", "code": "EMAIL_LOG_NOT_FOUND"},
        )
    result = await db.execute(
        select(EmailEvent)
        .where(EmailEvent.email_log_id == log_id)
        .order_by(EmailEvent.event_timestamp.asc())
    )
    return [
        {
            "id": str(e.id),
            "event_type": e.event_type,
            "event_timestamp": e.event_timestamp.isoformat(),
            "safe_metadata": e.safe_event_metadata,
        }
        for e in result.scalars().all()
    ]
