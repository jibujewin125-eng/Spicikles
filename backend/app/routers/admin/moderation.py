"""Marketplace and trading moderation.

Listings on Spicikles are trader bids, so that is what this module moderates.
There is no separate listings table and no second trading system.

Moderation is reversible and non-destructive. A bid is deactivated by moving its
``active_until`` into the past rather than by deleting the row, so the trading
history, the expressions raised against it and the messages attached to those
expressions all survive. Nothing here can change a price, alter an ownership
record or rewrite a bid's terms.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import (
    LISTINGS_MODERATE,
    LISTINGS_READ,
    TRADING_MANAGE,
    TRADING_READ,
)
from app.models import AuditLog, BidExpression, Message, Trader, TraderBid, User
from app.routers.admin.common import (
    Page,
    bad_request,
    conflict,
    count_rows,
    not_found,
    pagination_params,
    parse_uuid,
    require_reason,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(tags=["admin"])

# The workflow states a bid expression can hold. Kept in step with the CHECK
# constraint on the column.
_EXPRESSION_STATUSES = ("pending", "contacted", "transacted", "declined")


def _bid_row(
    bid: TraderBid, trader: Trader | None, user: User | None, expression_count: int = 0
) -> dict:
    now = datetime.now(UTC)
    active_until = bid.active_until
    if active_until is not None and active_until.tzinfo is None:
        active_until = active_until.replace(tzinfo=UTC)
    return {
        "id": str(bid.id),
        "public_id": bid.public_id,
        "commodity": bid.commodity,
        "bid_price_per_kg": float(bid.bid_price_per_kg),
        "image_url": bid.image_url,
        "created_at": to_iso(bid.created_at),
        "active_until": to_iso(bid.active_until),
        "is_active": active_until is None or active_until > now,
        "expression_count": expression_count,
        "trader": (
            {
                "id": str(trader.id),
                "store_name": trader.store_name,
                "verified": trader.verified,
                "zone": trader.zone,
                "email": user.email if user else None,
                "user_id": str(user.id) if user else None,
            }
            if trader
            else None
        ),
    }


# --------------------------------------------------------------------------
# Listings (trader bids)
# --------------------------------------------------------------------------


@router.get("/listings")
async def list_listings(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(LISTINGS_READ)),
    commodity: str | None = None,
    state: Literal["active", "expired", "all"] = "active",
    verified_only: bool = False,
    search: str | None = Query(None, max_length=200),
    sort: Literal["created_at", "bid_price_per_kg", "active_until"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    page: int = 1,
    page_size: int = 25,
):
    page, page_size = pagination_params(page, page_size)
    now = datetime.now(UTC)

    query = (
        select(TraderBid, Trader, User)
        .outerjoin(Trader, Trader.id == TraderBid.trader_id)
        .outerjoin(User, User.id == Trader.user_id)
    )

    if commodity:
        query = query.where(TraderBid.commodity == commodity)
    if state == "active":
        query = query.where(
            (TraderBid.active_until.is_(None)) | (TraderBid.active_until > now)
        )
    elif state == "expired":
        query = query.where(TraderBid.active_until <= now)
    if verified_only:
        query = query.where(Trader.verified.is_(True))
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(Trader.store_name).like(pattern),
                func.lower(func.coalesce(User.email, "")).like(pattern),
                func.lower(TraderBid.commodity).like(pattern),
            )
        )

    total = await count_rows(db, query)

    sort_column = {
        "created_at": TraderBid.created_at,
        "bid_price_per_kg": TraderBid.bid_price_per_kg,
        "active_until": TraderBid.active_until,
    }[sort]
    query = query.order_by(sort_column.asc() if order == "asc" else sort_column.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.all()

    bid_ids = [bid.id for bid, _, _ in rows]
    counts: dict = {}
    if bid_ids:
        counted = await db.execute(
            select(BidExpression.trader_bid_id, func.count(BidExpression.id))
            .where(BidExpression.trader_bid_id.in_(bid_ids))
            .group_by(BidExpression.trader_bid_id)
        )
        counts = {row[0]: int(row[1]) for row in counted.all()}

    return Page(page=page, page_size=page_size, total=total).envelope(
        [
            _bid_row(bid, trader, user, counts.get(bid.id, 0))
            for bid, trader, user in rows
        ]
    )


@router.get("/listings/{bid_id}")
async def get_listing(
    bid_id: str,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(LISTINGS_READ)),
):
    bid_uuid = parse_uuid(bid_id, "INVALID_BID_ID")
    result = await db.execute(
        select(TraderBid, Trader, User)
        .outerjoin(Trader, Trader.id == TraderBid.trader_id)
        .outerjoin(User, User.id == Trader.user_id)
        .where(TraderBid.id == bid_uuid)
    )
    row = result.one_or_none()
    if not row:
        raise not_found("BID_NOT_FOUND", "That listing does not exist.")

    bid, trader, user = row
    expression_count = int(
        (
            await db.execute(
                select(func.count(BidExpression.id)).where(
                    BidExpression.trader_bid_id == bid.id
                )
            )
        ).scalar()
        or 0
    )
    payload = _bid_row(bid, trader, user, expression_count)

    # Moderation history for this listing.
    history = (
        (
            await db.execute(
                select(AuditLog)
                .where(AuditLog.entity_type == "trader_bid")
                .where(AuditLog.entity_id == str(bid.id))
                .order_by(AuditLog.created_at.desc())
                .limit(20)
            )
        )
        .scalars()
        .all()
    )
    payload["moderation_history"] = [
        {
            "id": str(h.id),
            "created_at": to_iso(h.created_at),
            "action": h.action,
            "actor_email": h.actor_email,
            "reason": h.reason,
        }
        for h in history
    ]
    return payload


@router.post("/listings/{bid_id}/deactivate")
async def deactivate_listing(
    bid_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(LISTINGS_MODERATE)),
):
    """Hide a listing by expiring it.

    The row is preserved, along with every expression and message attached to
    it. This is the reversible alternative to deletion and is what moderation
    should use.
    """
    reason = require_reason(body.get("reason"), minimum=5)
    bid_uuid = parse_uuid(bid_id, "INVALID_BID_ID")

    bid = (
        await db.execute(select(TraderBid).where(TraderBid.id == bid_uuid))
    ).scalar_one_or_none()
    if not bid:
        raise not_found("BID_NOT_FOUND", "That listing does not exist.")

    now = datetime.now(UTC)
    existing_until = bid.active_until
    if existing_until is not None and existing_until.tzinfo is None:
        existing_until = existing_until.replace(tzinfo=UTC)
    if existing_until is not None and existing_until <= now:
        raise conflict("ALREADY_INACTIVE", "That listing is already inactive.")

    before = {"active_until": to_iso(bid.active_until)}
    bid.active_until = now - timedelta(seconds=1)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_BID_DEACTIVATED,
        entity_type="trader_bid",
        entity_id=bid.id,
        reason=reason,
        before=before,
        after={"active_until": to_iso(bid.active_until)},
        request=request,
    )
    await db.commit()
    return {
        "id": str(bid.id),
        "is_active": False,
        "active_until": to_iso(bid.active_until),
    }


@router.post("/listings/{bid_id}/restore")
async def restore_listing(
    bid_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(LISTINGS_MODERATE)),
):
    """Restore a listing that was hidden by moderation.

    Extends the expiry so the listing becomes visible again. A reason is
    optional here because restoring undoes a restriction rather than imposing
    one.
    """
    bid_uuid = parse_uuid(bid_id, "INVALID_BID_ID")
    bid = (
        await db.execute(select(TraderBid).where(TraderBid.id == bid_uuid))
    ).scalar_one_or_none()
    if not bid:
        raise not_found("BID_NOT_FOUND", "That listing does not exist.")

    now = datetime.now(UTC)
    existing_until = bid.active_until
    if existing_until is not None and existing_until.tzinfo is None:
        existing_until = existing_until.replace(tzinfo=UTC)
    if existing_until is None or existing_until > now:
        raise conflict("ALREADY_ACTIVE", "That listing is already active.")

    days = body.get("days", 7)
    try:
        days = int(days)
    except (TypeError, ValueError) as exc:
        raise bad_request("INVALID_DURATION", "Days must be a whole number.") from exc
    if not (1 <= days <= 365):
        raise bad_request(
            "INVALID_DURATION", "Restore duration must be between 1 and 365 days."
        )

    before = {"active_until": to_iso(bid.active_until)}
    bid.active_until = now + timedelta(days=days)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_BID_RESTORED,
        entity_type="trader_bid",
        entity_id=bid.id,
        reason=(body.get("reason") or "").strip()
        or f"Listing restored for {days} days",
        before=before,
        after={"active_until": to_iso(bid.active_until)},
        request=request,
    )
    await db.commit()
    return {
        "id": str(bid.id),
        "is_active": True,
        "active_until": to_iso(bid.active_until),
    }


# --------------------------------------------------------------------------
# Trading activity (bid expressions)
# --------------------------------------------------------------------------


def _expression_row(
    expr: BidExpression,
    bid: TraderBid | None,
    farmer: User | None,
    message_count: int = 0,
) -> dict:
    return {
        "id": str(expr.id),
        "created_at": to_iso(expr.created_at),
        "status": expr.status,
        "yield_qty_kg": float(expr.yield_qty_kg),
        "message_count": message_count,
        "farmer": (
            {
                "id": str(farmer.id),
                "email": farmer.email,
                "name": farmer.name,
                "suspended": farmer.suspended_at is not None,
            }
            if farmer
            else None
        ),
        "bid": (
            {
                "id": str(bid.id),
                "public_id": bid.public_id,
                "commodity": bid.commodity,
                "bid_price_per_kg": float(bid.bid_price_per_kg),
            }
            if bid
            else None
        ),
    }


@router.get("/trading")
async def list_trading_activity(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADING_READ)),
    status: Literal["pending", "contacted", "transacted", "declined"] | None = None,
    commodity: str | None = None,
    sort: Literal["created_at", "yield_qty_kg"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    page: int = 1,
    page_size: int = 25,
):
    """Every recorded expression of interest, with its counterparties."""
    page, page_size = pagination_params(page, page_size)

    query = (
        select(BidExpression, TraderBid, User)
        .outerjoin(TraderBid, TraderBid.id == BidExpression.trader_bid_id)
        .outerjoin(User, User.id == BidExpression.farmer_id)
    )
    if status:
        query = query.where(BidExpression.status == status)
    if commodity:
        query = query.where(TraderBid.commodity == commodity)

    total = await count_rows(db, query)

    sort_column = {
        "created_at": BidExpression.created_at,
        "yield_qty_kg": BidExpression.yield_qty_kg,
    }[sort]
    query = query.order_by(sort_column.asc() if order == "asc" else sort_column.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.all()

    expr_ids = [expr.id for expr, _, _ in rows]
    counts: dict = {}
    if expr_ids:
        counted = await db.execute(
            select(Message.expression_id, func.count(Message.id))
            .where(Message.expression_id.in_(expr_ids))
            .group_by(Message.expression_id)
        )
        counts = {row[0]: int(row[1]) for row in counted.all()}

    return Page(page=page, page_size=page_size, total=total).envelope(
        [
            _expression_row(expr, bid, farmer, counts.get(expr.id, 0))
            for expr, bid, farmer in rows
        ]
    )


@router.get("/trading/{expression_id}")
async def get_trading_record(
    expression_id: str,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADING_READ)),
):
    eid = parse_uuid(expression_id, "INVALID_EXPRESSION_ID")
    result = await db.execute(
        select(BidExpression, TraderBid, User)
        .outerjoin(TraderBid, TraderBid.id == BidExpression.trader_bid_id)
        .outerjoin(User, User.id == BidExpression.farmer_id)
        .where(BidExpression.id == eid)
    )
    row = result.one_or_none()
    if not row:
        raise not_found("EXPRESSION_NOT_FOUND", "That trading record does not exist.")

    expr, bid, farmer = row
    message_count = int(
        (
            await db.execute(
                select(func.count(Message.id)).where(Message.expression_id == expr.id)
            )
        ).scalar()
        or 0
    )
    payload = _expression_row(expr, bid, farmer, message_count)

    # Message contents are deliberately NOT returned. An investigator who needs
    # them must open the conversation itself, which keeps private correspondence
    # out of the administrative interface by default.
    payload["message_count_note"] = (
        "Message contents are not exposed here. Open the conversation to review it."
    )

    history = (
        (
            await db.execute(
                select(AuditLog)
                .where(AuditLog.entity_type == "bid_expression")
                .where(AuditLog.entity_id == str(expr.id))
                .order_by(AuditLog.created_at.desc())
                .limit(20)
            )
        )
        .scalars()
        .all()
    )
    payload["moderation_history"] = [
        {
            "id": str(h.id),
            "created_at": to_iso(h.created_at),
            "action": h.action,
            "actor_email": h.actor_email,
            "reason": h.reason,
        }
        for h in history
    ]
    return payload


@router.post("/trading/{expression_id}/decline")
async def decline_expression(
    expression_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(TRADING_MANAGE)),
):
    """Mark an expression declined as a moderation outcome.

    Only the workflow status changes. The quantity, the parties and the messages
    are left exactly as recorded, so the trading history stays intact.
    """
    reason = require_reason(body.get("reason"), minimum=5)
    eid = parse_uuid(expression_id, "INVALID_EXPRESSION_ID")

    expr = (
        await db.execute(select(BidExpression).where(BidExpression.id == eid))
    ).scalar_one_or_none()
    if not expr:
        raise not_found("EXPRESSION_NOT_FOUND", "That trading record does not exist.")
    if expr.status == "declined":
        raise conflict("ALREADY_DECLINED", "That expression is already declined.")

    before = {"status": expr.status}
    expr.status = "declined"
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_EXPRESSION_DECLINED,
        entity_type="bid_expression",
        entity_id=expr.id,
        reason=reason,
        before=before,
        after={"status": expr.status},
        request=request,
    )
    await db.commit()
    return {"id": str(expr.id), "status": expr.status}


@router.get("/marketplace/categories")
async def marketplace_categories(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(LISTINGS_READ)),
):
    """Commodity categories and their live counts.

    Read-only. The set of commodities is fixed by CHECK constraints on the
    underlying tables, so adding or removing one is a schema migration rather
    than a configuration change; this endpoint reports reality instead of
    offering a control that could not take effect.
    """
    bid_counts = (
        await db.execute(
            select(TraderBid.commodity, func.count(TraderBid.id))
            .group_by(TraderBid.commodity)
            .order_by(TraderBid.commodity)
        )
    ).all()
    return {
        "categories": [
            {"commodity": commodity, "bid_count": int(count)}
            for commodity, count in bid_counts
        ],
        "note": (
            "The commodity list is enforced by database constraints. Changing it "
            "requires a schema migration, not a configuration edit."
        ),
    }
