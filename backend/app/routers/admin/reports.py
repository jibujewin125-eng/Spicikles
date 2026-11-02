"""Reports and trust-and-safety investigation.

Reports are raised by users against a user, trader, bid, expression or message.
Internal notes recorded here are never exposed through any user-facing endpoint.

Evidence is referenced, never copied: a report stores the subject's type and
identifier so an investigator opens the original record rather than a snapshot
that can drift from it.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import REPORTS_MANAGE, REPORTS_READ
from app.models import (
    AdminAssignment,
    BidExpression,
    ContentReport,
    ReportNote,
    Trader,
    TraderBid,
    User,
)
from app.routers.admin.common import (
    Page,
    bad_request,
    count_rows,
    not_found,
    pagination_params,
    parse_uuid,
    require_reason,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(prefix="/reports", tags=["admin"])

ReportStatus = Literal["open", "investigating", "awaiting_info", "resolved", "closed"]

_ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "open": {"investigating", "awaiting_info", "resolved", "closed"},
    "investigating": {"awaiting_info", "resolved", "closed"},
    "awaiting_info": {"investigating", "resolved", "closed"},
    "resolved": {"closed"},
    # A closed case can be reopened if new information arrives, but it must go
    # through investigation again rather than jumping straight to resolved.
    "closed": {"investigating"},
}


async def _subject_summary(
    db: AsyncSession, subject_type: str, subject_id: str
) -> dict | None:
    """Resolve a report's subject to something an investigator can act on.

    Returns a small, safe summary — never the full record, and never any
    location data.
    """
    try:
        if subject_type == "user":
            user = (
                await db.execute(
                    select(User).where(User.id == parse_uuid(subject_id, "BAD_SUBJECT"))
                )
            ).scalar_one_or_none()
            if not user:
                return None
            return {
                "type": "user",
                "id": str(user.id),
                "label": user.name or user.email,
                "email": user.email,
                "role": user.role,
                "suspended": user.suspended_at is not None,
                "href": f"/admin/users/{user.id}",
            }

        if subject_type == "trader":
            trader = (
                await db.execute(
                    select(Trader).where(
                        Trader.id == parse_uuid(subject_id, "BAD_SUBJECT")
                    )
                )
            ).scalar_one_or_none()
            if not trader:
                return None
            return {
                "type": "trader",
                "id": str(trader.id),
                "label": trader.store_name,
                "verified": trader.verified,
                "verification_status": trader.verification_status,
                "href": f"/admin/verification/{trader.id}",
            }

        if subject_type == "trader_bid":
            bid = (
                await db.execute(
                    select(TraderBid).where(
                        TraderBid.id == parse_uuid(subject_id, "BAD_SUBJECT")
                    )
                )
            ).scalar_one_or_none()
            if not bid:
                return None
            return {
                "type": "trader_bid",
                "id": str(bid.id),
                "label": f"{bid.commodity} bid",
                "commodity": bid.commodity,
                "price_per_kg": float(bid.bid_price_per_kg),
                "active_until": to_iso(bid.active_until),
                "href": f"/admin/marketplace/{bid.id}",
            }

        if subject_type == "bid_expression":
            expr = (
                await db.execute(
                    select(BidExpression).where(
                        BidExpression.id == parse_uuid(subject_id, "BAD_SUBJECT")
                    )
                )
            ).scalar_one_or_none()
            if not expr:
                return None
            return {
                "type": "bid_expression",
                "id": str(expr.id),
                "label": "Farmer expression of interest",
                "status": expr.status,
                "quantity_kg": float(expr.yield_qty_kg),
                "href": f"/admin/trading/{expr.id}",
            }

        # Messages are intentionally not resolved to content here: an
        # investigator opens the conversation through the record itself.
        return {
            "type": subject_type,
            "id": subject_id,
            "label": subject_id,
            "href": None,
        }
    except Exception:  # noqa: BLE001 — a malformed target identifier must not
        # break the report list; every failure degrades to "no detail row".
        return None


def _report_row(
    report: ContentReport, reporter: User | None, assignee: User | None
) -> dict:
    return {
        "id": str(report.id),
        "created_at": to_iso(report.created_at),
        "updated_at": to_iso(report.updated_at),
        "category": report.category,
        "subject_type": report.subject_type,
        "subject_id": report.subject_id,
        "description": report.description,
        "status": report.status,
        "severity": report.severity,
        "resolution": report.resolution,
        "resolved_at": to_iso(report.resolved_at),
        "reporter": (
            {"id": str(reporter.id), "email": reporter.email} if reporter else None
        ),
        "assigned_to": (
            {"id": str(assignee.id), "email": assignee.email} if assignee else None
        ),
    }


@router.get("")
async def list_reports(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_READ)),
    status: ReportStatus | None = None,
    category: str | None = None,
    severity: Literal["low", "normal", "high", "critical"] | None = None,
    assigned_to_me: bool = False,
    page: int = 1,
    page_size: int = 25,
):
    page, page_size = pagination_params(page, page_size)

    # A report references ``users`` twice - the reporter and the assignee - so
    # the second join must be aliased. Joining the same table twice without an
    # alias leaves SQLAlchemy unable to infer either join condition, and it
    # raises when the statement is compiled for the row count.
    assignee_user = aliased(User)

    query = (
        select(ContentReport, User, assignee_user)
        .outerjoin(User, ContentReport.reporter_id == User.id)
        .outerjoin(assignee_user, ContentReport.assigned_to == assignee_user.id)
    )
    if status:
        query = query.where(ContentReport.status == status)
    if category:
        query = query.where(ContentReport.category == category)
    if severity:
        query = query.where(ContentReport.severity == severity)
    if assigned_to_me:
        query = query.where(ContentReport.assigned_to == ctx.user.id)

    total = await count_rows(db, query)
    query = query.order_by(ContentReport.created_at.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.all()

    return Page(page=page, page_size=page_size, total=total).envelope(
        [_report_row(report, reporter, assignee) for report, reporter, assignee in rows]
    )


@router.get("/summary")
async def reports_summary(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_READ)),
):
    """Counts by status and severity, aggregated in the database."""
    by_status = (
        await db.execute(
            select(ContentReport.status, func.count()).group_by(ContentReport.status)
        )
    ).all()
    by_severity = (
        await db.execute(
            select(ContentReport.severity, func.count())
            .where(ContentReport.status.in_(("open", "investigating", "awaiting_info")))
            .group_by(ContentReport.severity)
        )
    ).all()
    return {
        "by_status": {status: int(count) for status, count in by_status},
        "open_by_severity": {severity: int(count) for severity, count in by_severity},
    }


@router.get("/assignee-options")
async def list_assignee_options(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_MANAGE)),
):
    """Administrators the caller may assign a report to, on ``reports.manage``.

    The staff directory (``/admin/staff``) requires ``admins.manage``, which only
    a super administrator holds — yet ``verification_officer``, ``marketplace_ops``
    and ``support_officer`` are explicitly authorised to assign reports. Without
    this endpoint those roles could not populate the assignment dropdown at all.
    It returns the minimum the assignment flow needs, restricted to usable
    admin-type accounts (assigned, active, not suspended, not deleted).
    """
    result = await db.execute(
        select(User, AdminAssignment)
        .join(AdminAssignment, AdminAssignment.user_id == User.id)
        .where(
            User.role == "admin",
            User.is_active.is_(True),
            User.deleted_at.is_(None),
            User.suspended_at.is_(None),
        )
        .order_by(AdminAssignment.admin_role, User.email)
        .limit(200)
    )
    return {
        "items": [
            {
                "id": str(user.id),
                "email": user.email,
                "name": user.name,
                "admin_role": assignment.admin_role,
            }
            for user, assignment in result.all()
        ],
        "current_user_id": str(ctx.user.id),
    }


@router.get("/{report_id}")
async def get_report(
    report_id: str,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_READ)),
):
    rid = parse_uuid(report_id, "INVALID_REPORT_ID")
    result = await db.execute(
        select(ContentReport, User, User)
        .outerjoin(User, ContentReport.reporter_id == User.id)
        .outerjoin(User, ContentReport.assigned_to == User.id)
        .where(ContentReport.id == rid)
    )
    row = result.one_or_none()
    if not row:
        raise not_found("REPORT_NOT_FOUND", "That report does not exist.")

    report, reporter, assignee = row
    payload = _report_row(report, reporter, assignee)
    payload["subject"] = await _subject_summary(
        db, report.subject_type, report.subject_id
    )

    notes = (
        (
            await db.execute(
                select(ReportNote)
                .where(ReportNote.report_id == rid)
                .order_by(ReportNote.created_at)
            )
        )
        .scalars()
        .all()
    )
    payload["notes"] = [
        {
            "id": str(note.id),
            "body": note.body,
            "is_internal": note.is_internal,
            "created_at": to_iso(note.created_at),
            "author_id": str(note.author_id) if note.author_id else None,
        }
        for note in notes
    ]
    payload["allowed_transitions"] = sorted(
        _ALLOWED_TRANSITIONS.get(report.status, set())
    )
    return payload


@router.post("/{report_id}/status")
async def update_report_status(
    report_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_MANAGE)),
):
    """Advance a report through its workflow.

    Transitions are validated against the current state, so a case cannot jump
    from open straight to closed without being worked, and a resolution reason
    is required to close one.
    """
    rid = parse_uuid(report_id, "INVALID_REPORT_ID")
    new_status = (body.get("status") or "").strip()

    report = (
        await db.execute(select(ContentReport).where(ContentReport.id == rid))
    ).scalar_one_or_none()
    if not report:
        raise not_found("REPORT_NOT_FOUND", "That report does not exist.")

    allowed = _ALLOWED_TRANSITIONS.get(report.status, set())
    if new_status not in allowed:
        raise bad_request(
            "INVALID_TRANSITION",
            f"A report that is '{report.status}' cannot move to '{new_status}'. "
            f"Allowed: {', '.join(sorted(allowed)) or 'none'}.",
        )

    resolution = body.get("resolution")
    if new_status in ("resolved", "closed"):
        resolution = require_reason(resolution, minimum=5)

    before = {"status": report.status, "resolution": report.resolution}
    report.status = new_status
    if resolution is not None:
        report.resolution = str(resolution).strip()
    if new_status in ("resolved", "closed"):
        report.resolved_at = datetime.now(UTC)
    else:
        report.resolved_at = None

    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_REPORT_STATUS_CHANGED,
        entity_type="content_report",
        entity_id=report.id,
        reason=body.get("reason") or f"Status changed to {new_status}",
        before=before,
        after={"status": report.status, "resolution": report.resolution},
        request=request,
    )
    await db.commit()
    return {
        "id": str(report.id),
        "status": report.status,
        "resolution": report.resolution,
    }


@router.post("/{report_id}/assign")
async def assign_report(
    report_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_MANAGE)),
):
    """Assign the case to an administrator, or clear the assignment."""
    rid = parse_uuid(report_id, "INVALID_REPORT_ID")
    report = (
        await db.execute(select(ContentReport).where(ContentReport.id == rid))
    ).scalar_one_or_none()
    if not report:
        raise not_found("REPORT_NOT_FOUND", "That report does not exist.")

    assignee_id = body.get("assigned_to")
    before = {"assigned_to": str(report.assigned_to) if report.assigned_to else None}

    if assignee_id in (None, "", "me"):
        report.assigned_to = ctx.user.id
    elif assignee_id == "none":
        report.assigned_to = None
    else:
        target = parse_uuid(str(assignee_id), "INVALID_ASSIGNEE_ID")
        target_user = (
            await db.execute(select(User).where(User.id == target))
        ).scalar_one_or_none()
        if not target_user:
            raise not_found("USER_NOT_FOUND", "That administrator does not exist.")
        report.assigned_to = target

    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_REPORT_ASSIGNED,
        entity_type="content_report",
        entity_id=report.id,
        reason=body.get("reason") or "Assignment changed",
        before=before,
        after={"assigned_to": str(report.assigned_to) if report.assigned_to else None},
        request=request,
    )
    await db.commit()
    return {
        "id": str(report.id),
        "assigned_to": str(report.assigned_to) if report.assigned_to else None,
    }


@router.post("/{report_id}/notes")
async def add_report_note(
    report_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_MANAGE)),
):
    """Add an internal investigation note.

    Notes are internal by default and are never returned by a user-facing
    endpoint.
    """
    rid = parse_uuid(report_id, "INVALID_REPORT_ID")
    body_text = require_reason(body.get("body"), minimum=3)

    report = (
        await db.execute(select(ContentReport).where(ContentReport.id == rid))
    ).scalar_one_or_none()
    if not report:
        raise not_found("REPORT_NOT_FOUND", "That report does not exist.")

    note = ReportNote(
        report_id=rid,
        author_id=ctx.user.id,
        body=body_text,
        is_internal=True,
    )
    db.add(note)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_REPORT_NOTE_ADDED,
        entity_type="content_report",
        entity_id=report.id,
        # The note text is not copied into the audit trail; the note itself is
        # the record. Only the fact that one was added is audited.
        reason="Investigation note added",
        request=request,
    )
    await db.commit()

    return {
        "id": str(note.id),
        "report_id": str(rid),
        "created_at": to_iso(note.created_at),
    }
