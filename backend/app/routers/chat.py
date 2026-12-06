import logging
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import BidExpression, Message, Trader, TraderBid, User
from app.schemas import MessageCreate, OfferCreate, OfferRespond
from app.services.bid_identity import require_bid
from app.services.notification_service import NotificationService
from app.services.socket_service import send_chat_message

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["chat"])


async def _check_participant(
    expression_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession
) -> BidExpression:
    result = await db.execute(
        select(BidExpression)
        .options(joinedload(BidExpression.trader_bid))
        .where(BidExpression.id == expression_id)
    )
    expression = result.unique().scalar_one_or_none()
    if not expression:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Conversation not found", "code": "NOT_FOUND"},
        )

    trader_result = await db.execute(
        select(Trader).where(Trader.id == expression.trader_bid.trader_id)
    )
    trader = trader_result.scalar_one_or_none()
    trader_user_id = trader.user_id if trader else None

    if user_id != expression.farmer_id and user_id != trader_user_id:
        raise HTTPException(
            status_code=403, detail={"detail": "Not a participant", "code": "FORBIDDEN"}
        )

    return expression


def _message_to_dict(msg: Message) -> dict:
    return {
        "id": str(msg.id),
        "expression_id": str(msg.expression_id),
        "sender_id": str(msg.sender_id),
        "sender_name": msg.sender.name or msg.sender.email.split("@")[0],
        "sender_role": msg.sender.role,
        "receiver_id": str(msg.receiver_id),
        "content": msg.content,
        "message_type": msg.message_type or "text",
        "offer": msg.offer,
        "offer_status": msg.offer_status,
        "client_message_id": msg.client_message_id,
        "is_read": msg.is_read,
        "created_at": str(msg.created_at) if msg.created_at else None,
        "edited_at": str(msg.edited_at) if msg.edited_at else None,
        "deleted_at": str(msg.deleted_at) if msg.deleted_at else None,
    }


@router.get("/conversations", response_model=list[dict])
async def get_conversations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user_id = current_user.id

    # Batch-load expressions with trader_bid (and trader via TraderBid relationship)
    expressions_query = (
        select(BidExpression)
        .options(joinedload(BidExpression.trader_bid))
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .join(Trader, TraderBid.trader_id == Trader.id)
        .where(
            or_(
                BidExpression.farmer_id == user_id,
                Trader.user_id == user_id,
            )
        )
        .order_by(desc(BidExpression.created_at))
    )
    expressions_result = await db.execute(expressions_query)
    expressions = expressions_result.unique().scalars().all()

    if not expressions:
        return []

    # Batch-load all unique traders and their users in 2 queries (not N*2)
    unique_trader_ids = list({e.trader_bid.trader_id for e in expressions})
    trader_result = await db.execute(
        select(Trader).where(Trader.id.in_(unique_trader_ids))
    )
    traders_by_id = {t.id: t for t in trader_result.scalars().all()}

    trader_user_ids = [t.user_id for t in traders_by_id.values() if t.user_id]
    trader_user_result = await db.execute(
        select(User).where(User.id.in_(trader_user_ids))
    )
    trader_users_by_id = {u.id: u for u in trader_user_result.scalars().all()}

    # Batch-load farmers
    unique_farmer_ids = list({e.farmer_id for e in expressions})
    farmer_result = await db.execute(select(User).where(User.id.in_(unique_farmer_ids)))
    farmers_by_id = {u.id: u for u in farmer_result.scalars().all()}

    # Batch-load last messages and unread counts
    latest_msg_subq = (
        select(
            Message.expression_id,
            func.max(Message.created_at).label("max_created"),
        )
        .where(or_(Message.sender_id == user_id, Message.receiver_id == user_id))
        .group_by(Message.expression_id)
        .subquery()
    )

    last_messages_result = await db.execute(
        select(Message)
        .options(joinedload(Message.sender), joinedload(Message.receiver))
        .join(
            latest_msg_subq,
            and_(
                Message.expression_id == latest_msg_subq.c.expression_id,
                Message.created_at == latest_msg_subq.c.max_created,
            ),
        )
    )
    last_msg_map = {}
    for m in last_messages_result.unique().scalars().all():
        last_msg_map[m.expression_id] = m

    unread_counts_result = await db.execute(
        select(
            Message.expression_id,
            func.count(Message.id).label("cnt"),
        )
        .where(
            and_(
                Message.receiver_id == user_id,
                Message.is_read.is_(False),
            )
        )
        .group_by(Message.expression_id)
    )
    unread_map = {row.expression_id: row.cnt for row in unread_counts_result.all()}

    # Build result from preloaded data — no per-expression queries
    result = []
    for expression in expressions:
        last_msg = last_msg_map.get(expression.id)

        trader = traders_by_id.get(expression.trader_bid.trader_id)
        trader_user = trader_users_by_id.get(trader.user_id) if trader else None
        farmer = farmers_by_id.get(expression.farmer_id)

        if current_user.id == expression.farmer_id:
            other_user = trader_user
        else:
            other_user = farmer

        if not other_user:
            continue

        result.append(
            {
                "expression_id": str(expression.id),
                "bid_id": str(expression.trader_bid_id),
                "commodity": expression.trader_bid.commodity,
                "other_user_id": str(other_user.id),
                "other_user_name": other_user.name or other_user.email.split("@")[0],
                "other_user_role": other_user.role,
                "other_user_avatar_url": other_user.avatar_url,
                "other_user_location": (
                    (trader.manual_city or trader.zone) if trader else other_user.role
                ),
                "expression_status": expression.status,
                "yield_qty_kg": str(expression.yield_qty_kg),
                "bid_price_per_kg": str(expression.trader_bid.bid_price_per_kg),
                "last_message": _message_to_dict(last_msg) if last_msg else None,
                "unread_count": unread_map.get(expression.id, 0),
                "updated_at": str(last_msg.created_at)
                if last_msg and last_msg.created_at
                else str(expression.created_at)
                if expression.created_at
                else None,
            }
        )

    return result


@router.get("/conversations/by-expression/{expression_id}", response_model=dict)
async def get_conversation_by_expression(
    expression_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        eid = uuid.UUID(expression_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid expression ID", "code": "INVALID_ID"},
        ) from exc

    expression = await _check_participant(eid, current_user.id, db)

    trader_result = await db.execute(
        select(Trader).where(Trader.id == expression.trader_bid.trader_id)
    )
    trader = trader_result.scalar_one_or_none()
    trader_user_id = trader.user_id if trader else None
    trader_user_result = await db.execute(select(User).where(User.id == trader_user_id))
    trader_user = trader_user_result.scalar_one_or_none()

    farmer_result = await db.execute(
        select(User).where(User.id == expression.farmer_id)
    )
    farmer = farmer_result.scalar_one_or_none()

    if current_user.id == expression.farmer_id:
        other_user = trader_user
    else:
        other_user = farmer

    if not other_user:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Other user not found", "code": "USER_NOT_FOUND"},
        )

    return {
        "expression_id": str(expression.id),
        "bid_id": str(expression.trader_bid_id),
        "commodity": expression.trader_bid.commodity,
        "other_user_id": str(other_user.id),
        "other_user_name": other_user.name or other_user.email.split("@")[0],
        "other_user_role": other_user.role,
        "other_user_avatar_url": other_user.avatar_url,
        "other_user_location": (
            (trader.manual_city or trader.zone) if trader else other_user.role
        ),
        "expression_status": expression.status,
        "yield_qty_kg": str(expression.yield_qty_kg),
        "bid_price_per_kg": str(expression.trader_bid.bid_price_per_kg),
    }


@router.get("/conversations/{expression_id}/messages", response_model=list[dict])
async def get_messages(
    expression_id: str,
    before: str = Query(None),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        eid = uuid.UUID(expression_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid expression ID", "code": "INVALID_ID"},
        ) from exc

    await _check_participant(eid, current_user.id, db)

    query = (
        select(Message)
        .options(
            joinedload(Message.sender),
            joinedload(Message.receiver),
        )
        .where(Message.expression_id == eid)
    )

    if before:
        try:
            before_dt = datetime.fromisoformat(before.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail={"detail": "Invalid before timestamp", "code": "INVALID_BEFORE"},
            ) from exc
        query = query.where(Message.created_at < before_dt)

    query = query.order_by(desc(Message.created_at)).limit(limit + 1)
    result = await db.execute(query)
    messages = result.unique().scalars().all()

    has_more = len(messages) > limit
    if has_more:
        messages = messages[:-1]

    unread_ids = [
        m.id for m in messages if m.receiver_id == current_user.id and not m.is_read
    ]
    if unread_ids:
        await db.execute(
            Message.__table__.update()
            .where(Message.id.in_(unread_ids))
            .values(is_read=True)
        )
        # get_db() will commit after this endpoint returns — no need to commit here

    return [_message_to_dict(m) for m in reversed(messages)]


@router.post("/conversations/{expression_id}/messages", response_model=dict)
async def send_message(
    expression_id: str,
    body: MessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        eid = uuid.UUID(expression_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid expression ID", "code": "INVALID_ID"},
        ) from exc

    expression = await _check_participant(eid, current_user.id, db)

    trader_result = await db.execute(
        select(Trader).where(Trader.id == expression.trader_bid.trader_id)
    )
    trader = trader_result.scalar_one_or_none()

    if current_user.id == expression.farmer_id:
        receiver_id = trader.user_id if trader else None
    else:
        receiver_id = expression.farmer_id

    if not receiver_id:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Cannot determine recipient", "code": "NO_RECIPIENT"},
        )

    if body.client_message_id:
        existing = await db.execute(
            select(Message).where(
                Message.sender_id == current_user.id,
                Message.client_message_id == body.client_message_id,
            )
        )
        existing_msg = existing.scalar_one_or_none()
        if existing_msg:
            result = await db.execute(
                select(Message)
                .options(joinedload(Message.sender), joinedload(Message.receiver))
                .where(Message.id == existing_msg.id)
            )
            return _message_to_dict(result.unique().scalar_one())

    msg = Message(
        sender_id=current_user.id,
        receiver_id=receiver_id,
        expression_id=eid,
        content=body.content,
        message_type="text",
        client_message_id=body.client_message_id,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    result = await db.execute(
        select(Message)
        .options(joinedload(Message.sender), joinedload(Message.receiver))
        .where(Message.id == msg.id)
    )
    msg_full = result.unique().scalar_one()
    msg_dict = _message_to_dict(msg_full)

    try:
        notification_svc = NotificationService(db)
        sender_name = current_user.name or current_user.email.split("@")[0]
        await notification_svc.create_and_notify(
            user_id=receiver_id,
            type="new_message",
            title="New Message",
            body=f"{sender_name} sent you a message",
            metadata={
                "expression_id": str(eid),
                "bid_id": str(expression.trader_bid_id),
                "commodity": expression.trader_bid.commodity,
            },
        )
        await send_chat_message(receiver_id, msg_dict)
    except Exception:  # noqa: BLE001 — message is already committed; best-effort
        # side effects (notification push, socket emit) must not fail the
        # request. Loud log so dropped deliveries are visible in ops.
        logger.warning("Post-message side effect failed", exc_info=True)

    return msg_dict


@router.post("/conversations/{expression_id}/offers", response_model=dict)
async def send_offer(
    expression_id: str,
    body: OfferCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Trader sends a structured offer to the farmer in this conversation."""
    try:
        eid = uuid.UUID(expression_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid expression ID", "code": "INVALID_ID"},
        ) from exc

    expression = await _check_participant(eid, current_user.id, db)
    trader = (
        await db.execute(
            select(Trader).where(Trader.id == expression.trader_bid.trader_id)
        )
    ).scalar_one_or_none()
    if not trader or current_user.id != trader.user_id:
        raise HTTPException(
            status_code=403,
            detail={"detail": "Only the trader can send an offer", "code": "FORBIDDEN"},
        )

    if body.client_message_id:
        existing = (
            await db.execute(
                select(Message).where(
                    Message.sender_id == current_user.id,
                    Message.client_message_id == body.client_message_id,
                )
            )
        ).scalar_one_or_none()
        if existing:
            result = await db.execute(
                select(Message)
                .options(joinedload(Message.sender), joinedload(Message.receiver))
                .where(Message.id == existing.id)
            )
            return _message_to_dict(result.unique().scalar_one())

    payload = {
        "price_per_kg": str(body.price_per_kg),
        "quantity_kg": str(body.quantity_kg),
        "pickup_place": body.pickup_place,
        "note": body.note or "",
    }
    msg = Message(
        sender_id=current_user.id,
        receiver_id=expression.farmer_id,
        expression_id=eid,
        content="",
        message_type="offer",
        offer=payload,
        offer_status="pending",
        client_message_id=body.client_message_id,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    result = await db.execute(
        select(Message)
        .options(joinedload(Message.sender), joinedload(Message.receiver))
        .where(Message.id == msg.id)
    )
    msg_dict = _message_to_dict(result.unique().scalar_one())

    try:
        sender_name = current_user.name or current_user.email.split("@")[0]
        await NotificationService(db).create_and_notify(
            user_id=expression.farmer_id,
            type="new_offer",
            title="New offer",
            body=f"{sender_name} sent an offer for {expression.trader_bid.commodity}",
            metadata={"expression_id": str(eid), "offer_id": str(msg.id)},
        )
        await send_chat_message(expression.farmer_id, msg_dict)
    except Exception:  # noqa: BLE001 — message is already committed
        logger.warning("Post-offer side effect failed", exc_info=True)

    return msg_dict


@router.post(
    "/conversations/{expression_id}/offers/{offer_id}/respond", response_model=dict
)
async def respond_to_offer(
    expression_id: str,
    offer_id: str,
    body: OfferRespond,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Farmer accepts or counters a pending trader offer."""
    try:
        eid, oid = uuid.UUID(expression_id), uuid.UUID(offer_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid ID", "code": "INVALID_ID"},
        ) from exc

    expression = await _check_participant(eid, current_user.id, db)
    if current_user.id != expression.farmer_id:
        raise HTTPException(
            status_code=403,
            detail={
                "detail": "Only the farmer can respond to an offer",
                "code": "FORBIDDEN",
            },
        )

    offer_msg = (
        await db.execute(
            select(Message).where(
                Message.id == oid,
                Message.expression_id == eid,
                Message.message_type == "offer",
            )
        )
    ).scalar_one_or_none()
    if not offer_msg:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Offer not found", "code": "OFFER_NOT_FOUND"},
        )
    if offer_msg.offer_status != "pending":
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "Offer already responded to",
                "code": "OFFER_ALREADY_RESPONDED",
            },
        )

    if body.decision == "accept":
        offer_msg.offer_status = "accepted"
        expression.status = "accepted"
        system_content = f"Offer accepted at ₹{offer_msg.offer.get('price_per_kg')}/kg"
    else:
        offer_msg.offer_status = "countered"
        expression.status = "contacted"
        system_content = f"Counter offer: ₹{body.counter_price_per_kg}/kg"
        db.add(
            Message(
                sender_id=current_user.id,
                receiver_id=expression.trader_bid.trader.user_id
                if expression.trader_bid.trader
                else offer_msg.sender_id,
                expression_id=eid,
                content=system_content,
                message_type="text",
            )
        )

    await db.commit()

    notification_body = (
        f"Your offer for {expression.trader_bid.commodity} was accepted"
        if body.decision == "accept"
        else f"You received a counter offer for {expression.trader_bid.commodity}"
    )
    try:
        await NotificationService(db).create_and_notify(
            user_id=offer_msg.sender_id,
            type="offer_response",
            title="Offer update",
            body=notification_body,
            metadata={"expression_id": str(eid), "offer_id": str(oid)},
        )
    except Exception:  # noqa: BLE001 — notification is best-effort
        logger.warning("Offer response notification failed", exc_info=True)

    return {
        "status": body.decision,
        "expression_status": expression.status,
        "message": system_content,
    }


@router.get("/conversations/by-bid/{bid_id}")
async def get_conversation_by_bid(
    bid_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bid = await require_bid(bid_id, db)

    result = await db.execute(
        select(BidExpression)
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .join(Trader, TraderBid.trader_id == Trader.id)
        .where(
            BidExpression.trader_bid_id == bid.id,
            or_(
                BidExpression.farmer_id == current_user.id,
                Trader.user_id == current_user.id,
            ),
        )
    )
    expression = result.unique().scalar_one_or_none()

    return {"expression_id": str(expression.id) if expression else None}
