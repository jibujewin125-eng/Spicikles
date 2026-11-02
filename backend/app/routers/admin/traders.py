"""Trader verification.

``traders.verified`` remains the single enforcement flag: ``traders.py`` refuses
to let an unverified trader create a bid, and the existing database policies key
off it. It is set true only when the workflow state reaches ``approved`` and
false whenever it leaves, so the two can never disagree.

What this module can honestly do is bounded by what the platform collects today.
Registration captures a store name, an optional zone, an address and a business
type. It does not collect identity documents, so there is no document review,
preview or download here — inventing those screens would mean shipping controls
with no data behind them.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import TRADERS_READ, TRADERS_UPDATE, TRADERS_VERIFY
from app.models import AuditLog, Trader, TraderBid, User
from app.routers.admin.common import (
    Page,
    conflict,
    count_rows,
    not_found,
    pagination_params,
    parse_uuid,
    require_reason,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(prefix="/traders", tags=["admin"])

VerificationStatus = Literal[
    "pending", "in_review", "needs_info", "approved", "rejected"
]


def _trader_row(trader: Trader, user: User | None) -> dict:
    return {
        "id": str(trader.id),
        "user_id": str(trader.user_id),
        "store_name": trader.store_name,
        "verified": trader.verified,
        "verification_status": trader.verification_status,
        "verification_note": trader.verification_note,
        "verified_at": to_iso(trader.verified_at),
        "zone": trader.zone,
        "address": trader.address,
        "business_type": trader.business_type,
        "created_at": to_iso(trader.created_at),
        "account": (
            {
                "name": user.name,
                "email": user.email,
                "is_active": user.is_active,
                "suspended": user.suspended_at is not None,
                "created_at": to_iso(user.created_at),
            }
            if user
            else None
        ),
    }


@router.get("")
async def list_traders(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_READ)),
    verified: bool | None = None,
    verification_status: VerificationStatus | None = None,
    zone: str | None = Query(None, max_length=100),
    search: str | None = Query(None, max_length=200),
    sort: Literal["created_at", "store_name", "zone"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    page: int = 1,
    page_size: int = 25,
):
    """Paginated trader directory.

    ``verified`` is kept alongside ``verification_status`` so the existing
    dashboard call shape continues to work.
    """
    page, page_size = pagination_params(page, page_size)

    query = select(Trader, User).outerjoin(User, User.id == Trader.user_id)

    if verified is not None:
        query = query.where(Trader.verified.is_(verified))
    if verification_status:
        query = query.where(Trader.verification_status == verification_status)
    if zone:
        query = query.where(Trader.zone == zone)
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(Trader.store_name).like(pattern),
                func.lower(func.coalesce(Trader.zone, "")).like(pattern),
                func.lower(func.coalesce(User.email, "")).like(pattern),
            )
        )

    total = await count_rows(db, query)

    sort_column = {
        "created_at": Trader.created_at,
        "store_name": Trader.store_name,
        "zone": Trader.zone,
    }[sort]
    query = query.order_by(sort_column.asc() if order == "asc" else sort_column.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.all()

    return Page(page=page, page_size=page_size, total=total).envelope(
        [_trader_row(trader, user) for trader, user in rows]
    )


@router.get("/zones")
async def list_zones(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_READ)),
):
    """Distinct zones with counts, for the filter control.

    A real aggregate rather than a hardcoded list, so the filter reflects the
    data that actually exists.
    """
    result = await db.execute(
        select(Trader.zone, func.count(Trader.id))
        .where(Trader.zone.is_not(None), Trader.zone != "")
        .group_by(Trader.zone)
        .order_by(Trader.zone)
    )
    return {
        "zones": [{"zone": zone, "count": int(count)} for zone, count in result.all()]
    }


@router.get("/{trader_id}")
async def get_trader(
    trader_id: str,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_READ)),
):
    tid = parse_uuid(trader_id, "INVALID_TRADER_ID")
    result = await db.execute(
        select(Trader, User)
        .outerjoin(User, User.id == Trader.user_id)
        .where(Trader.id == tid)
    )
    row = result.one_or_none()
    if not row:
        raise not_found("TRADER_NOT_FOUND", "That trader does not exist.")

    trader, user = row
    payload = _trader_row(trader, user)
    payload["bid_count"] = int(
        (
            await db.execute(
                select(func.count(TraderBid.id)).where(TraderBid.trader_id == trader.id)
            )
        ).scalar()
        or 0
    )

    decisions = (
        (
            await db.execute(
                select(AuditLog)
                .where(
                    AuditLog.entity_type == "trader",
                    AuditLog.entity_id == str(trader.id),
                )
                .order_by(AuditLog.created_at.desc())
                .limit(20)
            )
        )
        .scalars()
        .all()
    )
    payload["decisions"] = [
        {
            "id": str(d.id),
            "created_at": to_iso(d.created_at),
            "action": d.action,
            "actor_email": d.actor_email,
            "reason": d.reason,
        }
        for d in decisions
    ]

    return payload


async def _apply_decision(
    db: AsyncSession,
    *,
    ctx: AdminContext,
    request: Request,
    trader: Trader,
    new_status: str,
    note: str | None,
    action: str,
) -> dict:
    """Move a trader through the verification workflow.

    The enforcement flag and the workflow state are written together so they
    cannot drift apart.
    """
    before = {
        "verified": trader.verified,
        "verification_status": trader.verification_status,
        "verification_note": trader.verification_note,
    }

    trader.verification_status = new_status
    trader.verification_note = note
    # The single source of truth that traders.py checks when creating a bid.
    trader.verified = new_status == "approved"
    if new_status == "approved":
        trader.verified_at = datetime.now(UTC)
        trader.verified_by = ctx.user.id
    else:
        trader.verified_at = None
        trader.verified_by = None

    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=action,
        entity_type="trader",
        entity_id=trader.id,
        reason=note,
        before=before,
        after=audit_service.snapshot(
            fields=["verified", "verification_status", "verification_note"], obj=trader
        ),
        request=request,
    )
    await db.commit()

    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "verified": trader.verified,
        "verification_status": trader.verification_status,
        "verification_note": trader.verification_note,
        "verified_at": to_iso(trader.verified_at),
    }


async def _load_trader(db: AsyncSession, trader_id: str) -> Trader:
    tid = parse_uuid(trader_id, "INVALID_TRADER_ID")
    result = await db.execute(select(Trader).where(Trader.id == tid))
    trader = result.scalar_one_or_none()
    if not trader:
        raise not_found("TRADER_NOT_FOUND", "That trader does not exist.")
    return trader


@router.patch("/{trader_id}/verify")
async def verify_trader(
    trader_id: str,
    request: Request,
    body: dict | None = None,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_VERIFY)),
):
    """Approve a trader. Retained at its existing path and method."""
    trader = await _load_trader(db, trader_id)
    if trader.verified and trader.verification_status == "approved":
        raise conflict("ALREADY_VERIFIED", "That trader is already verified.")

    body = body or {}
    note = (body.get("note") or "").strip() or None
    return await _apply_decision(
        db,
        ctx=ctx,
        request=request,
        trader=trader,
        new_status="approved",
        note=note,
        action=audit_service.ACTION_TRADER_VERIFIED,
    )


@router.patch("/{trader_id}/reject")
async def reject_trader(
    trader_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_VERIFY)),
):
    """Reject a verification with a reason. The trader can be reconsidered later."""
    reason = require_reason(body.get("reason"), minimum=5)
    trader = await _load_trader(db, trader_id)
    return await _apply_decision(
        db,
        ctx=ctx,
        request=request,
        trader=trader,
        new_status="rejected",
        note=reason,
        action=audit_service.ACTION_TRADER_REJECTED,
    )


@router.patch("/{trader_id}/request-info")
async def request_more_information(
    trader_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_VERIFY)),
):
    """Ask for more information before deciding."""
    note = require_reason(body.get("note"), minimum=5)
    trader = await _load_trader(db, trader_id)
    return await _apply_decision(
        db,
        ctx=ctx,
        request=request,
        trader=trader,
        new_status="needs_info",
        note=note,
        action=audit_service.ACTION_TRADER_INFO_REQUESTED,
    )


@router.patch("/{trader_id}/unverify")
async def unverify_trader(
    trader_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_VERIFY)),
):
    """Withdraw verification.

    This has an immediate, real effect: ``traders.py`` refuses to create a bid
    for an unverified trader, so withdrawing verification stops them listing.
    """
    reason = require_reason(body.get("reason"), minimum=5)
    trader = await _load_trader(db, trader_id)
    if not trader.verified:
        raise conflict("NOT_VERIFIED", "That trader is not currently verified.")

    return await _apply_decision(
        db,
        ctx=ctx,
        request=request,
        trader=trader,
        new_status="rejected",
        note=reason,
        action=audit_service.ACTION_TRADER_UNVERIFIED,
    )


@router.patch("/{trader_id}")
async def update_trader(
    trader_id: str,
    request: Request,
    body: dict | None = None,
    store_name: str | None = None,
    zone: str | None = None,
    address: str | None = None,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADERS_UPDATE)),
):
    """Correct a trader's public profile details.

    Accepts a JSON body, and also the original query parameters, so the existing
    client contract keeps working. Editing these fields changes what farmers see
    in discovery, so the change is audited.
    """
    trader = await _load_trader(db, trader_id)
    body = body or {}

    updates = {
        "store_name": body.get("store_name", store_name),
        "zone": body.get("zone", zone),
        "address": body.get("address", address),
    }
    updates = {k: v for k, v in updates.items() if v is not None}
    if not updates:
        raise not_found("NOTHING_TO_UPDATE", "No supported field was supplied.")

    before = audit_service.snapshot(fields=updates.keys(), obj=trader)
    for field, value in updates.items():
        if field == "store_name" and not str(value).strip():
            raise conflict("INVALID_STORE_NAME", "Store name cannot be empty.")
        setattr(trader, field, value)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_TRADER_UPDATED,
        entity_type="trader",
        entity_id=trader.id,
        reason=body.get("reason") or "Profile corrected by administrator",
        before=before,
        after=audit_service.snapshot(fields=updates.keys(), obj=trader),
        request=request,
    )
    await db.commit()

    return _trader_row(trader, None)
