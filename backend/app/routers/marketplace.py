from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import Trader, TraderBid, LiveRate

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


@router.get("/product/{product_id}")
async def get_marketplace_product(
    product_id: str,
    db: AsyncSession = Depends(get_db),
):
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
            Trader.contact_phone,
        )
        .join(Trader, TraderBid.trader_id == Trader.id)
        .where(TraderBid.id == product_id)
    )
    row = result.one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    return {
        "id": str(row.id),
        "name": row.commodity.replace("_", " ").title(),
        "category": row.commodity,
        "store_name": row.store_name,
        "price": f"{float(row.bid_price_per_kg):,.0f}",
        "price_per_kg": float(row.bid_price_per_kg),
        "verified": bool(row.verified),
        "location": row.zone or "Kerala",
        "address": row.address,
        "contact_phone": row.contact_phone,
        "quantity": "Available",
        "grade": "Premium",
        "bg": "from-amber-900/40 to-amber-950/40",
        "image": row.image_url or f"/images/spices/{row.commodity}.jpg",
    }
