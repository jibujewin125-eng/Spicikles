"""Administrative messaging monitor (read-only, audited).

Admins can inspect conversation metadata and thread content for support and
dispute resolution. Access to a thread is written to the audit log; nothing
here can send a message or change an offer.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import MESSAGES_READ
from app.models import BidExpression, Message, Trader, TraderBid, User
from app.routers.admin.common import Page, count_rows, pagination_params
from app.routers.chat import _message_to_dict
from app.services import audit as audit_service

router = APIRouter(prefix="/messages", tags=["admin"])


@router.get("")
async def list_conversations(
    commodity: str | None = Query(None, max_length=50),
    expression_status: str | None = Query(None, max_length=20),
    participant: str | None = Query(None, max_length=255),
    pagination: tuple[int, int] = Depends(pagination_params),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(MESSAGES_READ)),
):
    page, page_size = pagination
    query = (
        select(BidExpression)
        .options(joinedload(BidExpression.trader_bid))
        .order_by(BidExpression.created_at.desc())
    )
    if commodity:
        query = query.join(BidExpression.trader_bid).where(
            TraderBid.commodity == commodity
        )
    if expression_status:
        query = query.where(BidExpression.status == expression_status)

    total = await count_rows(db, query)
    rows = await db.execute(query.limit(page_size).offset((page - 1) * page_size))
    expressions = rows.unique().scalars().all()

    trader_ids = list({e.trader_bid.trader_id for e in expressions})
    traders = (
        {
            t.id: t
            for t in (await db.execute(select(Trader).where(Trader.id.in_(trader_ids))))
            .scalars()
            .all()
        }
        if trader_ids
        else {}
    )
    user_ids = {t.user_id for t in traders.values()} | {
        e.farmer_id for e in expressions
    }
    users = (
        {
            u.id: u
            for u in (await db.execute(select(User).where(User.id.in_(user_ids))))
            .scalars()
            .all()
        }
        if user_ids
        else {}
    )

    items = []
    for e in expressions:
        trader = traders.get(e.trader_bid.trader_id)
        farmer = users.get(e.farmer_id)
        trader_user = users.get(trader.user_id) if trader else None
        farmer_name = farmer.name or farmer.email.split("@")[0] if farmer else "Unknown"
        trader_name = (
            trader_user.name or trader_user.email.split("@")[0]
            if trader_user
            else "Unknown"
        )
        if participant and participant.lower() not in (
            farmer_name.lower(),
            trader_name.lower(),
        ):
            continue
        items.append(
            {
                "expression_id": str(e.id),
                "commodity": e.trader_bid.commodity,
                "status": e.status,
                "farmer_name": farmer_name,
                "farmer_avatar_url": farmer.avatar_url if farmer else None,
                "trader_name": trader_name,
                "trader_avatar_url": trader_user.avatar_url if trader_user else None,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
        )
    return Page(page, page_size, total).envelope(items)


@router.get("/{expression_id}")
async def get_conversation(
    expression_id: UUID,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(MESSAGES_READ)),
):
    expression = (
        (
            await db.execute(
                select(BidExpression)
                .options(joinedload(BidExpression.trader_bid))
                .where(BidExpression.id == expression_id)
            )
        )
        .unique()
        .scalar_one_or_none()
    )
    if expression is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Conversation not found", "code": "NOT_FOUND"},
        )

    result = await db.execute(
        select(Message)
        .options(joinedload(Message.sender), joinedload(Message.receiver))
        .where(Message.expression_id == expression_id)
        .order_by(Message.created_at.asc())
        .limit(200)
    )
    messages = [_message_to_dict(m) for m in result.unique().scalars().all()]

    # Every admin read of private content is recorded.
    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="messages.admin_view",
        entity_type="bid_expression",
        entity_id=str(expression_id),
        reason="Administrator inspected a conversation thread",
        context={
            "message_count": len(messages),
            "commodity": expression.trader_bid.commodity,
        },
    )
    await db.commit()

    return {
        "expression_id": str(expression.id),
        "commodity": expression.trader_bid.commodity,
        "status": expression.status,
        "yield_qty_kg": str(expression.yield_qty_kg),
        "bid_price_per_kg": str(expression.trader_bid.bid_price_per_kg),
        "messages": messages,
    }
