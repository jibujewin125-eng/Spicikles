from datetime import datetime, timezone, timedelta

from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LiveRate, HistoricalRate, User
from app.services.geo_service import find_nearby_traders
from app.services.ai_service import get_profit_recommendation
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

    trend_advice = await _calculate_trend_advice(db, commodity, results, yield_qty_kg, sell_window)

    live_result = await db.execute(
        select(LiveRate)
        .where(LiveRate.commodity == commodity)
        .order_by(desc(LiveRate.scraped_at))
        .limit(1)
    )
    live = live_result.scalar_one_or_none()
    market_price = float(live.price_per_kg) if live else 0
    market_profit_per_kg = max(market_price - (base_rate / yield_qty_kg if yield_qty_kg > 0 else 0), 0)
    market_profit_total = market_price * yield_qty_kg

    return {
        "results": results[:5],
        "trend_advice": trend_advice,
        "current_market_price_per_kg": round(market_price, 2),
        "market_profit_per_kg": round(market_profit_per_kg, 2),
        "market_profit_total": round(market_profit_total, 2),
    }


async def _calculate_trend_advice(
    db: AsyncSession,
    commodity: str,
    top_bids: list[dict],
    quantity: float,
    sell_window: str,
) -> dict:
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    hist_result = await db.execute(
        select(HistoricalRate)
        .where(
            HistoricalRate.commodity == commodity,
            HistoricalRate.date >= cutoff.date(),
        )
        .order_by(HistoricalRate.date)
    )
    rows = hist_result.scalars().all()

    live_result = await db.execute(
        select(LiveRate)
        .where(LiveRate.commodity == commodity)
        .order_by(desc(LiveRate.scraped_at))
        .limit(1)
    )
    live = live_result.scalar_one_or_none()
    current_price = float(live.price_per_kg) if live else 0

    historical = [
        {"date": r.date.isoformat(), "price_per_kg": float(r.price_per_kg)}
        for r in rows
    ]

    ai_result = await get_profit_recommendation(
        commodity=commodity,
        current_price=current_price,
        historical_prices=historical,
        top_bids=top_bids[:3],
        quantity=quantity,
        sell_window=sell_window,
    )

    if ai_result:
        return {"advice": ai_result["advice"], "reason": ai_result["reason"]}

    if not live:
        return {"advice": "HOLD", "reason": "No live rate data available"}

    prices = [h["price_per_kg"] for h in historical if h.get("price_per_kg")]
    if len(prices) < 2:
        return {"advice": "HOLD", "reason": "Insufficient historical data for AI analysis"}

    sma_14 = sum(prices[-14:]) / min(len(prices[-14:]), 14) if prices else current_price

    if current_price > sma_14:
        return {"advice": "SELL_NOW", "reason": f"Price (₹{current_price:.0f}) above 14-day average (₹{sma_14:.0f}) — favourable to sell."}
    else:
        return {"advice": "HOLD", "reason": f"Price (₹{current_price:.0f}) below 14-day average (₹{sma_14:.0f}) — consider waiting for a better rate."}
