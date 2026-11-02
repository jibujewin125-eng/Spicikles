from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import HistoricalRate, LiveRate, TransactionLog, User

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview")
async def get_analytics_overview(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(UTC)

    txn_result = await db.execute(
        select(TransactionLog).where(
            TransactionLog.farmer_id == current_user.id,
            func.extract("month", TransactionLog.sale_date) == now.month,
            func.extract("year", TransactionLog.sale_date) == now.year,
        )
    )
    txns = txn_result.scalars().all()
    total_revenue = sum(
        float(t.total_revenue or t.qty_kg * t.price_per_kg) for t in txns
    )

    commodity_rev: dict[str, float] = {}
    for t in txns:
        commodity_rev[t.commodity] = commodity_rev.get(t.commodity, 0) + float(
            t.total_revenue or t.qty_kg * t.price_per_kg
        )

    total_all = sum(commodity_rev.values()) or 1
    commodity_breakdown = []
    colors = ["#16a34a", "#d97706", "#dc2626", "#2563eb"]
    for i, (name, rev) in enumerate(sorted(commodity_rev.items(), key=lambda x: -x[1])):
        commodity_breakdown.append(
            {
                "name": name.replace("_", " ").title(),
                "revenue": f"₹{rev:,.0f}",
                "share": round((rev / total_all) * 100, 1),
                "color": colors[i % len(colors)],
            }
        )

    rates_result = await db.execute(
        select(LiveRate).order_by(LiveRate.commodity, desc(LiveRate.scraped_at))
    )
    rates = rates_result.scalars().all()
    # One row per commodity: latest scrape wins.
    latest_by_commodity: dict[str, LiveRate] = {}
    for r in rates:
        latest_by_commodity.setdefault(r.commodity, r)

    market_trends = []
    price_trend = []
    for commodity, r in sorted(latest_by_commodity.items()):
        price = float(r.price_per_kg)
        price_trend.append(price)
        # Change vs the most recent historical row before this auction day.
        prev_row = await db.execute(
            select(HistoricalRate.price_per_kg)
            .where(
                HistoricalRate.commodity == commodity,
                HistoricalRate.date < (r.auction_date or r.scraped_at.date()),
            )
            .order_by(desc(HistoricalRate.date))
            .limit(1)
        )
        previous = prev_row.scalar()
        change_percent = None
        if previous:
            change_percent = round((price - float(previous)) / float(previous) * 100, 1)
        market_trends.append(
            {
                "commodity": r.commodity.replace("_", " ").title(),
                "price": f"₹{price:,.0f}",
                "change": (
                    f"+{change_percent:.1f}%"
                    if change_percent and change_percent > 0
                    else f"{change_percent:.1f}%"
                    if change_percent and change_percent < 0
                    else "+0%"
                ),
                "up": (change_percent or 0) >= 0,
                "auction_date": r.auction_date.isoformat() if r.auction_date else None,
                "stale": r.is_indicative,
            }
        )

    monthly = await db.execute(
        select(
            func.extract("month", TransactionLog.sale_date).label("month"),
            func.sum(TransactionLog.total_revenue).label("revenue"),
        )
        .where(
            TransactionLog.farmer_id == current_user.id,
            func.extract("year", TransactionLog.sale_date) == now.year,
        )
        .group_by(func.extract("month", TransactionLog.sale_date))
        .order_by("month")
    )
    monthly_revenue = [
        {"month": f"Month {int(r.month)}", "value": float(r.revenue or 0)}
        for r in monthly.all()
    ]

    return {
        "total_revenue": round(total_revenue, 2),
        "total_revenue_formatted": f"₹{total_revenue:,.0f}",
        "change_percent": 0,
        "stats": [
            {
                "label": "This Month",
                "value": f"₹{total_revenue:,.0f}",
                "change": "—",
                "up": True,
            },
            {
                "label": "Transactions",
                "value": str(len(txns)),
                "change": "—",
                "up": True,
            },
            {
                "label": "Avg Price",
                "value": f"₹{(sum(float(t.price_per_kg) for t in txns) / len(txns)):,.0f}"
                if txns
                else "—",
                "change": "—",
                "up": True,
            },
            {
                "label": "Best Spice",
                "value": max(commodity_rev, key=commodity_rev.get, default="—")
                .replace("_", " ")
                .title()
                if commodity_rev
                else "—",
                "change": "",
                "up": True,
            },
        ],
        "commodity_breakdown": commodity_breakdown,
        "market_trends": market_trends,
        "monthly_revenue": monthly_revenue,
        "earnings_spark": [float(r.total_revenue or 0) for r in txns],
        "price_trend": [float(r.price_per_kg) for r in rates[:20]],
    }


@router.get("/sales")
async def get_analytics_sales(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(UTC)

    month_txns = await db.execute(
        select(TransactionLog).where(
            TransactionLog.farmer_id == current_user.id,
            func.extract("month", TransactionLog.sale_date) == now.month,
        )
    )
    month_rev = sum(
        float(t.total_revenue or t.qty_kg * t.price_per_kg)
        for t in month_txns.scalars().all()
    )

    last_month = now.month - 1 or 12
    last_year = now.year if now.month > 1 else now.year - 1
    last_txns = await db.execute(
        select(TransactionLog).where(
            TransactionLog.farmer_id == current_user.id,
            func.extract("month", TransactionLog.sale_date) == last_month,
            func.extract("year", TransactionLog.sale_date) == last_year,
        )
    )
    last_rev = sum(
        float(t.total_revenue or t.qty_kg * t.price_per_kg)
        for t in last_txns.scalars().all()
    )

    return {
        "this_month": f"₹{month_rev:,.0f}",
        "last_month": f"₹{last_rev:,.0f}",
        "best_month": "—",
    }


@router.get("/recommendations")
async def get_recommendations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rates_result = await db.execute(
        select(LiveRate).order_by(desc(LiveRate.scraped_at)).limit(4)
    )
    rates = rates_result.scalars().all()

    recommendations = []
    for r in rates:
        recommendations.append(
            {
                "commodity": r.commodity.replace("_", " ").title(),
                "price": float(r.price_per_kg),
                "advice": "HOLD" if r.is_indicative else "SELL",
                "reason": f"Current market rate is ₹{float(r.price_per_kg):,.0f}/kg. "
                f"{'Indicative price — verify before trading.' if r.is_indicative else 'Favorable selling conditions.'}",
            }
        )

    return {"recommendations": recommendations}
