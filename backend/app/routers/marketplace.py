import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import Trader, TraderBid, User, LiveRate

router = APIRouter(prefix="/marketplace", tags=["marketplace"])


@router.get("/listings")
async def get_marketplace_listings(
    commodity: str = Query(None),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(
            TraderBid.id,
            TraderBid.commodity,
            TraderBid.bid_price_per_kg,
            TraderBid.image_url,
            TraderBid.active_until,
            TraderBid.created_at,
            Trader.store_name,
            Trader.verified,
            Trader.zone,
        )
        .join(Trader, TraderBid.trader_id == Trader.id)
        .where(TraderBid.active_until.is_(None) | (TraderBid.active_until > datetime.now(timezone.utc)))
        .order_by(desc(TraderBid.created_at))
    )
    if commodity:
        query = query.where(TraderBid.commodity == commodity)

    result = await db.execute(query)
    rows = result.all()

    listings = []
    for row in rows:
        listings.append({
            "id": str(row.id),
            "name": row.commodity.replace("_", " ").title(),
            "category": row.commodity,
            "store_name": row.store_name,
            "price": f"{float(row.bid_price_per_kg):,.0f}",
            "verified": bool(row.verified),
            "location": row.zone or "Kerala",
            "quantity": "Available",
            "offers": 0,
            "change": "—",
            "grade": "Premium",
            "distance": row.zone or "Kerala",
            "bg": "from-amber-900/40 to-amber-950/40",
            "image": row.image_url or f"/images/spices/{row.commodity}.jpg",
            "up": True,
        })

    return listings


def _market_rate_for_commodity(commodity: str, live_rate: LiveRate | None) -> dict | None:
    """Return both avg and max live rates for the commodity, or None."""
    if live_rate:
        return {
            "avg": float(live_rate.price_per_kg),
            "max": float(live_rate.max_price_per_kg) if live_rate.max_price_per_kg is not None else float(live_rate.price_per_kg),
        }
    return None


# Commodity-specific defaults for fields not stored in DB
_COMMODITY_DEFAULTS: dict[str, dict] = {
    "cardamom": {"description": "High-quality cardamom sourced directly from Kerala farms. Rich aroma and strong flavor, ideal for culinary and medicinal use.", "moisture": "< 10%", "quality": "Grade A, hand-picked", "delivery": "Free delivery within Kerala for orders above 50 kg. Pan-India shipping available."},
    "black_pepper": {"description": "Premium black pepper (Tellicherry/ Malabar). Bold, pungent flavor with high piperine content.", "moisture": "< 12%", "quality": "Grade A, sun-dried", "delivery": "Pan-India shipping. Bulk orders preferred."},
    "turmeric": {"description": "Organic turmeric from Kerala with high curcumin content. Ideal for culinary and health-conscious buyers.", "moisture": "< 10%", "quality": "Grade A, hand-picked", "delivery": "Free delivery within Kerala for bulk orders."},
    "nutmeg": {"description": "Fresh nutmeg sourced from the spice gardens of Kerala. Rich, warm flavor with excellent oil content.", "moisture": "< 12%", "quality": "Grade A, hand-graded", "delivery": "Pan-India shipping. COD available in major cities."},
}


@router.get("/product/{product_id}")
async def get_marketplace_product(
    product_id: str,
    db: AsyncSession = Depends(get_db),
):
    try:
        product_uuid = uuid.UUID(product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"detail": "Invalid product ID format", "code": "INVALID_UUID"})

    result = await db.execute(
        select(
            TraderBid.id,
            TraderBid.commodity,
            TraderBid.bid_price_per_kg,
            TraderBid.image_url,
            TraderBid.active_until,
            TraderBid.created_at,
            Trader.store_name,
            Trader.verified,
            Trader.zone,
            Trader.address,
            Trader.user_id,
        )
        .join(Trader, TraderBid.trader_id == Trader.id)
        .where(TraderBid.id == product_uuid)
    )
    row = result.one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    # Fetch seller user for name and role
    user_result = await db.execute(
        select(User).where(User.id == row.user_id)
    )
    seller_user = user_result.scalar_one_or_none()

    # Fetch latest live rate for market rate comparison
    live_result = await db.execute(
        select(LiveRate)
        .where(LiveRate.commodity == row.commodity)
        .order_by(desc(LiveRate.scraped_at))
        .limit(1)
    )
    live_rate = live_result.scalar_one_or_none()

    # Get commodity-specific defaults
    defaults = _COMMODITY_DEFAULTS.get(row.commodity, _COMMODITY_DEFAULTS["cardamom"])

    seller_name = row.store_name
    if not seller_name and seller_user:
        seller_name = seller_user.name or seller_user.email.split("@")[0] if seller_user.email else "Trader"
    if not seller_name:
        seller_name = "Trader"

    market_rates = _market_rate_for_commodity(row.commodity, live_rate)

    return {
        "id": str(row.id),
        "name": row.commodity.replace("_", " ").title(),
        "category": row.commodity,
        "store_name": row.store_name,
        "price": f"{float(row.bid_price_per_kg):,.0f}",
        "price_per_kg": float(row.bid_price_per_kg),
        "marketRate": market_rates["avg"] if market_rates else None,
        "maxMarketRate": market_rates["max"] if market_rates else None,
        "change": "—",
        "up": True,
        "verified": bool(row.verified),
        "location": row.zone or "Kerala",
        "address": row.address,
        "quantity": "Available",
        "grade": "Premium",
        "description": defaults["description"],
        "moisture": defaults["moisture"],
        "quality": defaults["quality"],
        "delivery": defaults["delivery"],
        "bg": "from-amber-900/40 to-amber-950/40",
        "image": row.image_url or f"/images/spices/{row.commodity}.jpg",
        "seller": {
            "name": seller_name,
            "role": seller_user.role if seller_user else "trader",
            "rating": 4.5,
            "reviews": 12,
        },
    }
