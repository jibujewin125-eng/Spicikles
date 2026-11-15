from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import BidExpression, Trader, TraderBid, TransactionLog, User
from app.schemas import UserProfileUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/profile")
async def get_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # PAYMENT_GATE_REMOVED — tier and tokens_remaining removed from /users/profile response
    response = {
        "id": str(current_user.id),
        "name": current_user.name or current_user.email.split("@")[0],
        "email": current_user.email,
        "role": current_user.role,
        # The avatar belongs here: the profile screen reads this response to
        # show the photo the account already has. Without it the screen
        # always fell back to the placeholder, so a photo that had been
        # uploaded and saved looked as though it had never been taken.
        "avatar_url": current_user.avatar_url,
        "created_at": current_user.created_at.isoformat(),
        "store": None,
    }

    if current_user.role == "trader":
        result = await db.execute(
            select(Trader).where(Trader.user_id == current_user.id)
        )
        trader = result.scalar_one_or_none()
        if trader:
            response["store"] = {
                "store_name": trader.store_name,
                "verified": trader.verified,
                "address": trader.address,
                "zone": trader.zone,
            }

    return response


@router.get("/expressions")
async def get_expressions(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == "farmer":
        result = await db.execute(
            select(BidExpression, TraderBid, Trader, User)
            .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
            .join(Trader, TraderBid.trader_id == Trader.id)
            .join(User, Trader.user_id == User.id)
            .where(BidExpression.farmer_id == current_user.id)
            .order_by(desc(BidExpression.created_at))
        )
        rows = result.all()
        return [
            {
                "id": str(expr.id),
                "trader_name": user.name or user.email.split("@")[0],
                "store_name": trader.store_name,
                "commodity": bid.commodity,
                "bid_price_per_kg": float(bid.bid_price_per_kg),
                "yield_qty_kg": float(expr.yield_qty_kg),
                "status": expr.status,
                "created_at": expr.created_at.isoformat(),
            }
            for expr, bid, trader, user in rows
        ]

    if current_user.role == "trader":
        trader_result = await db.execute(
            select(Trader).where(Trader.user_id == current_user.id)
        )
        trader = trader_result.scalar_one_or_none()
        if not trader:
            return []

        result = await db.execute(
            select(BidExpression, TraderBid, User)
            .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
            .join(User, BidExpression.farmer_id == User.id)
            .where(TraderBid.trader_id == trader.id)
            .order_by(desc(BidExpression.created_at))
        )
        rows = result.all()
        return [
            {
                "id": str(expr.id),
                "farmer_name": farmer.name or farmer.email.split("@")[0],
                "farmer_email": farmer.email,
                "commodity": bid.commodity,
                "bid_price_per_kg": float(bid.bid_price_per_kg),
                "yield_qty_kg": float(expr.yield_qty_kg),
                "status": expr.status,
                "created_at": expr.created_at.isoformat(),
            }
            for expr, bid, farmer in rows
        ]

    return []


@router.get("/transactions")
async def get_transactions(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == "farmer":
        result = await db.execute(
            select(TransactionLog)
            .where(TransactionLog.farmer_id == current_user.id)
            .order_by(desc(TransactionLog.sale_date))
        )
        txns = result.scalars().all()
        return [
            {
                "id": str(txn.id),
                "commodity": txn.commodity,
                "qty_kg": float(txn.qty_kg),
                "price_per_kg": float(txn.price_per_kg),
                "total_revenue": float(txn.total_revenue),
                "trader_name": txn.trader_name or "Direct sale",
                "sale_date": txn.sale_date.isoformat(),
                "notes": txn.notes,
                "created_at": txn.created_at.isoformat(),
            }
            for txn in txns
        ]

    if current_user.role == "trader":
        trader_result = await db.execute(
            select(Trader).where(Trader.user_id == current_user.id)
        )
        trader = trader_result.scalar_one_or_none()
        if not trader:
            return []

        result = await db.execute(
            select(
                TraderBid,
                func.count(BidExpression.id).label("expression_count"),
            )
            .outerjoin(BidExpression, TraderBid.id == BidExpression.trader_bid_id)
            .where(TraderBid.trader_id == trader.id)
            .group_by(TraderBid.id)
            .order_by(desc(TraderBid.created_at))
        )
        rows = result.all()
        return [
            {
                "id": bid.public_id,
                "commodity": bid.commodity,
                "bid_price_per_kg": float(bid.bid_price_per_kg),
                "active_until": bid.active_until.isoformat(),
                "expression_count": count,
                "created_at": bid.created_at.isoformat(),
            }
            for bid, count in rows
        ]

    return []


@router.patch("/profile", response_model=dict)
async def update_profile(
    body: UserProfileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if body.email is not None and body.email.lower() != current_user.email.lower():
        existing = await db.execute(
            select(User.id).where(User.email == body.email.lower())
        )
        if existing.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"detail": "Email is already in use", "code": "EMAIL_TAKEN"},
            )
        current_user.email = body.email.lower()

    if body.name is not None:
        current_user.name = body.name.strip()

    # "avatar_url in model_fields_set" rather than "is not None": the field is
    # optional, so a request that does not mention the avatar must leave it
    # alone, while a request that explicitly sends null must CLEAR it. Without
    # that distinction the avatar could be uploaded and stored but never
    # removed.
    if "avatar_url" in body.model_fields_set:
        current_user.avatar_url = body.avatar_url

    await db.commit()
    await db.refresh(current_user)

    return {
        "id": str(current_user.id),
        "name": current_user.name or current_user.email.split("@")[0],
        "email": current_user.email,
        "role": current_user.role,
        "avatar_url": current_user.avatar_url,
    }
