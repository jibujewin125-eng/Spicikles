"""Administrative monitoring of the communication system.

Only assignment-backed permissions grant access. No provider secrets, OTPs,
reset links or private message content are ever returned.
"""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import NOTIFICATIONS_MANAGE, REPORTS_MANAGE
from app.models import (
    AdminAlert,
    EmailEvent,
    EmailLog,
    IssueReport,
)
from app.routers.admin.common import Page, count_rows, pagination_params
from app.services.email.email_queue import process_outbox

router = APIRouter(prefix="/communications", tags=["admin"])


class AlertUpdate(BaseModel):
    status: str = Field(pattern="^(open|acknowledged|resolved)$")


class IssueReportUpdate(BaseModel):
    status: str = Field(pattern="^(open|in_progress|resolved|closed)$")
    severity: str | None = Field(default=None, pattern="^(low|medium|high|critical)$")
    admin_notes: str | None = Field(default=None, max_length=2000)


@router.get("/email/overview")
async def email_overview(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    now = datetime.now(UTC)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    rows = await db.execute(
        select(EmailLog.status, func.count()).group_by(EmailLog.status)
    )
    by_status = {str(s): int(c) for s, c in rows.all()}
    today_count = (
        await db.execute(
            select(func.count())
            .select_from(EmailLog)
            .where(EmailLog.created_at >= today)
        )
    ).scalar() or 0
    return {
        "total": sum(by_status.values()),
        "sent_today": int(today_count),
        "by_status": by_status,
        "window_start": (now - timedelta(days=30)).isoformat(),
    }


@router.get("/email/logs")
async def admin_email_logs(
    email_type: str | None = Query(None, max_length=50),
    delivery_status: str | None = Query(None, max_length=20),
    recipient: str | None = Query(None, max_length=255),
    pagination: tuple[int, int] = Depends(pagination_params),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    page, page_size = pagination
    query = select(EmailLog).order_by(EmailLog.created_at.desc())
    if email_type:
        query = query.where(EmailLog.email_type == email_type)
    if delivery_status:
        query = query.where(EmailLog.status == delivery_status)
    if recipient:
        query = query.where(EmailLog.recipient_email.ilike(f"%{recipient}%"))
    total = await count_rows(db, query)
    rows = await db.execute(query.limit(page_size).offset((page - 1) * page_size))
    items = [
        {
            "id": str(r.id),
            "recipient": r.recipient_email,
            "sender": r.sender_email,
            "email_type": r.email_type,
            "subject": r.subject,
            "resend_email_id": r.resend_email_id,
            "status": r.status,
            "safe_error_message": r.safe_error_message,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows.scalars().all()
    ]
    return Page(page, page_size, total).envelope(items)


@router.get("/email/logs/{log_id}/events")
async def admin_email_events(
    log_id: UUID,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    log = (
        await db.execute(select(EmailLog).where(EmailLog.id == log_id))
    ).scalar_one_or_none()
    if log is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Email log not found", "code": "EMAIL_LOG_NOT_FOUND"},
        )
    rows = await db.execute(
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
        for e in rows.scalars().all()
    ]


@router.get("/alerts")
async def list_admin_alerts(
    alert_status: str | None = Query(None, max_length=20),
    severity: str | None = Query(None, max_length=20),
    pagination: tuple[int, int] = Depends(pagination_params),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    page, page_size = pagination
    query = select(AdminAlert).order_by(AdminAlert.created_at.desc())
    if alert_status:
        query = query.where(AdminAlert.status == alert_status)
    if severity:
        query = query.where(AdminAlert.severity == severity)
    total = await count_rows(db, query)
    rows = await db.execute(query.limit(page_size).offset((page - 1) * page_size))
    return Page(page, page_size, total).envelope(
        [
            {
                "id": str(a.id),
                "alert_type": a.alert_type,
                "severity": a.severity,
                "title": a.title,
                "body": a.body,
                "status": a.status,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in rows.scalars().all()
        ]
    )


@router.patch("/alerts/{alert_id}")
async def update_admin_alert(
    alert_id: UUID,
    body: AlertUpdate,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    result = await db.execute(
        update(AdminAlert)
        .where(AdminAlert.id == alert_id)
        .values(
            status=body.status,
            acknowledged_by=ctx.user.id if body.status != "open" else None,
            acknowledged_at=datetime.now(UTC) if body.status != "open" else None,
            resolved_at=datetime.now(UTC) if body.status == "resolved" else None,
        )
    )
    if not result.rowcount:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Alert not found", "code": "ALERT_NOT_FOUND"},
        )
    await db.commit()
    return {"status": "updated"}


@router.get("/issue-reports")
async def admin_issue_reports(
    report_status: str | None = Query(None, max_length=20),
    pagination: tuple[int, int] = Depends(pagination_params),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_MANAGE)),
):
    page, page_size = pagination
    query = select(IssueReport).order_by(IssueReport.created_at.desc())
    if report_status:
        query = query.where(IssueReport.status == report_status)
    total = await count_rows(db, query)
    rows = await db.execute(query.limit(page_size).offset((page - 1) * page_size))
    return Page(page, page_size, total).envelope(
        [
            {
                "id": str(r.id),
                "user_id": str(r.user_id) if r.user_id else None,
                "category": r.category,
                "title": r.title,
                "description": r.description,
                "page_url": r.page_url,
                "status": r.status,
                "severity": r.severity,
                "admin_notes": r.admin_notes,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows.scalars().all()
        ]
    )


@router.patch("/issue-reports/{report_id}")
async def update_issue_report(
    report_id: UUID,
    body: IssueReportUpdate,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_MANAGE)),
):
    values = {"status": body.status, "updated_at": datetime.now(UTC)}
    if body.severity is not None:
        values["severity"] = body.severity
    if body.admin_notes is not None:
        values["admin_notes"] = body.admin_notes
    if body.status == "resolved":
        values["resolved_at"] = datetime.now(UTC)
    result = await db.execute(
        update(IssueReport).where(IssueReport.id == report_id).values(**values)
    )
    if not result.rowcount:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Report not found", "code": "REPORT_NOT_FOUND"},
        )
    await db.commit()
    return {"status": "updated"}


@router.post("/outbox/process")
async def run_outbox(
    batch_size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(NOTIFICATIONS_MANAGE)),
):
    """Manual trigger for environments without a scheduler."""
    processed = await process_outbox(db, batch_size=batch_size)
    await db.commit()
    return {"processed": processed}
