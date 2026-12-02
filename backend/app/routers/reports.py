"""Authenticated in-app issue reporting."""

from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import IssueReport, User
from app.services.email.email_queue import enqueue

router = APIRouter(prefix="/reports", tags=["reports"])


class IssueReportCreate(BaseModel):
    category: str = Field(min_length=2, max_length=50)
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=5000)
    page_url: str | None = Field(default=None, max_length=500)
    severity: str = Field(default="medium", pattern="^(low|medium|high|critical)$")


@router.post("", status_code=status.HTTP_201_CREATED)
async def submit_issue_report(
    body: IssueReportCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = IssueReport(
        user_id=current_user.id,
        category=body.category,
        title=body.title,
        description=body.description,
        page_url=body.page_url,
        severity=body.severity,
        status="open",
    )
    db.add(report)
    await db.flush()

    key = uuid4().hex
    await enqueue(
        db,
        channel="email",
        notification_type="admin_alert",
        payload={
            "recipient": settings.alert_email_to,
            "subject": f"[Spicikles] New issue report: {body.title[:80]}",
            "template_name": "admin_alert",
            "context": {
                "alert_type": "issue_report",
                "severity": body.severity,
                "details": f"{body.category}: {body.title[:120]}",
            },
        },
        idempotency_key=f"issue-report-admin:{key}",
        user_id=None,
    )
    await enqueue(
        db,
        channel="email",
        notification_type="support_confirmation",
        payload={
            "recipient": current_user.email,
            "subject": "We received your Spicikles report",
            "template_name": "support_confirmation",
            "context": {
                "user_name": current_user.name or current_user.email.split("@")[0],
                "ticket_id": str(report.id)[:8],
                "topic": body.category,
            },
        },
        idempotency_key=f"issue-report-ack:{key}",
        user_id=current_user.id,
    )
    await db.commit()
    return {"id": str(report.id), "status": "open"}


@router.get("")
async def list_my_issue_reports(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(IssueReport)
        .where(IssueReport.user_id == current_user.id)
        .order_by(IssueReport.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return [
        {
            "id": str(r.id),
            "category": r.category,
            "title": r.title,
            "status": r.status,
            "severity": r.severity,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in result.scalars().all()
    ]
