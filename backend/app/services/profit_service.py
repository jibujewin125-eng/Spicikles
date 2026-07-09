from datetime import datetime, timezone, timedelta

from sqlalchemy import select, func, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LiveRate, HistoricalRate, User
from app.services.geo_service import find_nearby_traders
from app.core.config import settings


async def calculate_profit(
    db: AsyncSession,
    commodity: str,
    yield_qty_kg: float,
    latitude: float,
    longitude: float,
    user: User,
    sell_window: str = "flexible",
) -> dict:
    base_rate = settings.transport_base_rate_per_km

    try:
        nearby = await find_nearby_traders(
            db, lat=latitude, lng=longitude, commodity=commodity
        )
    except Exception:
        nearby = []

    results = []
    for trader in nearby:
        distance = trader["distance_km"] or 0
        transport_cost = distance * base_rate
        bid_price = float(trader["bid_price_per_kg"])
        net_profit_total = (bid_price * yield_qty_kg) - transport_cost
        net_profit_per_kg = bid_price - (transport_cost / yield_qty_kg if yield_qty_kg > 0 else 0)

        bid_id = str(trader["bid_id"]) if trader.get("bid_id") else ""

        results.append({
            "trader_id": str(trader["id"]),
            "trader_name": trader["store_name"],
            "bid_price_per_kg": bid_price,
            "bid_id": bid_id,
            "distance_km": round(distance, 1),
            "transport_cost": round(transport_cost, 2),
            "net_profit_per_kg": round(net_profit_per_kg, 2),
            "net_profit_total": round(net_profit_total, 2),
        })

    results.sort(key=lambda r: r["net_profit_total"], reverse=True)

    trend_advice = await _calculate_trend_advice(db, commodity)
    tokens_remaining = user.tokens_remaining if user.tier == "free" else -1

    return {
        "results": results[:5],
        "trend_advice": trend_advice,
        "tokens_remaining": tokens_remaining,
    }


async def _calculate_trend_advice(db: AsyncSession, commodity: str) -> dict:
    today_result = await db.execute(
        select(LiveRate)
        .where(LiveRate.commodity == commodity)
        .order_by(desc(LiveRate.scraped_at))
        .limit(1)
    )
    today_rate = today_result.scalar_one_or_none()
    if not today_rate:
        return {"advice": "HOLD", "reason": "No live rate data available"}

    current_price = float(today_rate.price_per_kg)

    fourteen_days_ago = datetime.now(timezone.utc).date() - timedelta(days=14)
    hist_result = await db.execute(
        select(func.avg(HistoricalRate.price_per_kg))
        .where(
            HistoricalRate.commodity == commodity,
            HistoricalRate.date >= fourteen_days_ago,
        )
    )
    sma_14 = hist_result.scalar()
    if not sma_14:
        return {"advice": "HOLD", "reason": "Insufficient historical data"}

    sma_14_val = float(sma_14)

    if current_price > sma_14_val:
        return {"advice": "SELL_NOW", "reason": "Price above 14-day average"}

    seven_days_ago = datetime.now(timezone.utc).date() - timedelta(days=7)
    hist_7_result = await db.execute(
        select(func.avg(HistoricalRate.price_per_kg))
        .where(
            HistoricalRate.commodity == commodity,
            HistoricalRate.date >= seven_days_ago,
        )
    )
    sma_7 = hist_7_result.scalar()
    sma_7_val = float(sma_7) if sma_7 else current_price

    downtrend_pct = ((sma_14_val - current_price) / sma_14_val) * 100

    if downtrend_pct < 5:
        return {"advice": "HOLD", "reason": "Market recovering"}
    else:
        return {"advice": "SELL_NOW", "reason": "Declining market"}
