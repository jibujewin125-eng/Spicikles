"""Audit trail access.

Read and export only. There is deliberately no create, update or delete here:
the table rejects modification at the database level, so the interface must not
offer what the database would refuse.

Exports are themselves audited, so extracting the trail leaves a record of who
took it and over what range.
"""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import AUDIT_READ, REPORTS_EXPORT
from app.models import AuditLog
from app.routers.admin.common import (
    Page,
    count_rows,
    csv_safe,
    pagination_params,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(prefix="/audit", tags=["admin"])

# Columns carried into an export. ``context`` can hold free-form internal detail
# and ``ip_address``/``user_agent`` are withheld from bulk exports as they are
# only needed for a specific investigation.
_EXPORT_COLUMNS = [
    "created_at",
    "action",
    "outcome",
    "actor_email",
    "actor_role",
    "entity_type",
    "entity_id",
    "reason",
]


@router.get("")
async def list_audit_logs(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(AUDIT_READ)),
    action: str | None = Query(None, max_length=80),
    actor: str | None = Query(None, max_length=255),
    entity_type: str | None = Query(None, max_length=60),
    entity_id: str | None = Query(None, max_length=120),
    outcome: str | None = Query(None, pattern="^(success|failure|denied)$"),
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    page: int = 1,
    page_size: int = 25,
):
    """Searchable, paginated audit trail, newest first."""
    page, page_size = pagination_params(page, page_size)

    query = select(AuditLog)
    if action:
        query = query.where(AuditLog.action == action)
    if actor:
        query = query.where(AuditLog.actor_email.ilike(f"%{actor.strip()}%"))
    if entity_type:
        query = query.where(AuditLog.entity_type == entity_type)
    if entity_id:
        query = query.where(AuditLog.entity_id == entity_id)
    if outcome:
        query = query.where(AuditLog.outcome == outcome)
    if date_from:
        query = query.where(AuditLog.created_at >= date_from)
    if date_to:
        query = query.where(AuditLog.created_at <= date_to)

    total = await count_rows(db, query)
    query = query.order_by(AuditLog.created_at.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.scalars().all()

    return Page(page=page, page_size=page_size, total=total).envelope(
        [
            {
                "id": str(row.id),
                "created_at": to_iso(row.created_at),
                "action": row.action,
                "outcome": row.outcome,
                "actor_id": str(row.actor_id) if row.actor_id else None,
                "actor_email": row.actor_email,
                "actor_role": row.actor_role,
                "entity_type": row.entity_type,
                "entity_id": row.entity_id,
                "reason": row.reason,
                "before_state": row.before_state,
                "after_state": row.after_state,
                "context": row.context,
                "request_id": row.request_id,
                "ip_address": row.ip_address,
            }
            for row in rows
        ]
    )


@router.get("/actions")
async def list_actions(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(AUDIT_READ)),
):
    """Distinct recorded action names, for the filter control."""
    result = await db.execute(
        select(AuditLog.action).distinct().order_by(AuditLog.action)
    )
    return {"actions": [row[0] for row in result.all()]}


@router.get("/export")
async def export_audit_logs(
    request: Request,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(REPORTS_EXPORT)),
    action: str | None = None,
    actor: str | None = None,
    entity_type: str | None = None,
    outcome: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int = Query(5000, ge=1, le=20000),
):
    """Export the audit trail as CSV.

    Bounded by ``limit`` so a single request cannot attempt to stream an
    unbounded number of rows. Every field is neutralised against spreadsheet
    formula injection before writing.
    """
    query = select(AuditLog)
    if action:
        query = query.where(AuditLog.action == action)
    if actor:
        query = query.where(AuditLog.actor_email.ilike(f"%{actor.strip()}%"))
    if entity_type:
        query = query.where(AuditLog.entity_type == entity_type)
    if outcome:
        query = query.where(AuditLog.outcome == outcome)
    if date_from:
        query = query.where(AuditLog.created_at >= date_from)
    if date_to:
        query = query.where(AuditLog.created_at <= date_to)

    result = await db.execute(query.order_by(AuditLog.created_at.desc()).limit(limit))
    rows = result.scalars().all()

    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(_EXPORT_COLUMNS)
    for row in rows:
        writer.writerow(
            [
                csv_safe(to_iso(row.created_at)),
                csv_safe(row.action),
                csv_safe(row.outcome),
                csv_safe(row.actor_email),
                csv_safe(row.actor_role),
                csv_safe(row.entity_type),
                csv_safe(row.entity_id),
                csv_safe(row.reason),
            ]
        )

    # Exporting the audit trail is itself a notable action.
    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_EXPORT_GENERATED,
        entity_type="audit_log",
        reason="Audit trail exported as CSV",
        context={
            "scope": "audit_log",
            "row_count": len(rows),
            "filters": {
                "action": action,
                "actor": actor,
                "entity_type": entity_type,
                "outcome": outcome,
                "date_from": to_iso(date_from),
                "date_to": to_iso(date_to),
            },
        },
        request=request,
    )
    await db.commit()

    buffer.seek(0)
    filename = f"audit-log-{datetime.now(UTC).strftime('%Y%m%d-%H%M%S')}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
