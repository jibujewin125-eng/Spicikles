from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import BidExpression, Trader, TraderBid, TransactionLog, User

router = APIRouter(prefix="/activity", tags=["activity"])


@router.get("")
async def get_activity(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    items = []

    if current_user.role == "farmer":
        txns = await db.execute(
            select(TransactionLog)
            .where(TransactionLog.farmer_id == current_user.id)
            .order_by(desc(TransactionLog.created_at))
            .limit(10)
        )
        for txn in txns.scalars().all():
            items.append(
                {
                    "type": "transaction",
                    "title": f"Sold {txn.qty_kg} kg {txn.commodity.replace('_', ' ')}",
                    "subtitle": txn.trader_name or "Direct sale",
                    "timeLabel": _time_ago(txn.created_at),
                    "status": "Completed",
                    "statusColor": "primary",
                    "_sort_dt": txn.created_at,
                }
            )

        expressions = await db.execute(
            select(BidExpression)
            .where(BidExpression.farmer_id == current_user.id)
            .order_by(desc(BidExpression.created_at))
            .limit(10)
        )
        for expr in expressions.scalars().all():
            bid = await db.get(TraderBid, expr.trader_bid_id)
            commodity_name = bid.commodity.replace("_", " ") if bid else "spices"
            items.append(
                {
                    "type": "expression",
                    "title": f"Interest in {commodity_name}",
                    "subtitle": f"{expr.yield_qty_kg} kg offered",
                    "timeLabel": _time_ago(expr.created_at),
                    "status": expr.status.title(),
                    "statusColor": "amber" if expr.status == "pending" else "primary",
                    "_sort_dt": expr.created_at,
                }
            )

    elif current_user.role == "trader":
        trader = await db.execute(
            select(Trader).where(Trader.user_id == current_user.id)
        )
        trader = trader.scalar_one_or_none()
        if trader:
            expressions = await db.execute(
                select(BidExpression)
                .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
                .where(TraderBid.trader_id == trader.id)
                .order_by(desc(BidExpression.created_at))
                .limit(10)
            )
            for expr in expressions.scalars().all():
                items.append(
                    {
                        "type": "expression",
                        "title": "New interest from farmer",
                        "subtitle": f"{expr.yield_qty_kg} kg requested",
                        "timeLabel": _time_ago(expr.created_at),
                        "status": expr.status.title(),
                        "statusColor": "amber"
                        if expr.status == "pending"
                        else "primary",
                        "_sort_dt": expr.created_at,
                    }
                )

    items.sort(
        key=lambda x: x.get("_sort_dt") or datetime.min.replace(tzinfo=UTC),
        reverse=True,
    )
    # Remove internal sort key before returning
    for item in items:
        item.pop("_sort_dt", None)
    return items[:20]


def _time_ago(dt: datetime) -> str:
    if not dt:
        return ""
    diff = datetime.now(UTC) - dt
    if diff.days > 0:
        return f"{diff.days}d ago"
    if diff.seconds >= 3600:
        return f"{diff.seconds // 3600}h ago"
    if diff.seconds >= 60:
        return f"{diff.seconds // 60}m ago"
    return "Just now"
