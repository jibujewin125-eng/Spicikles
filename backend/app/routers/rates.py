import json
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.redis import get_redis
from app.models import LiveRate, HistoricalRate, User
from app.schemas import LiveRateResponse, HistoricalRateResponse

router = APIRouter(prefix="/rates", tags=["rates"])


@router.get("/live")
async def get_live_rates(db: AsyncSession = Depends(get_db)):
    redis_conn = await get_redis()
    if redis_conn:
        cached = await redis_conn.get("live_rates")
        if cached:
            rates_data = json.loads(cached)
            return {"rates": [LiveRateResponse(**r) for r in rates_data]}

    result = await db.execute(
        select(LiveRate)
        .distinct(LiveRate.commodity)
        .order_by(LiveRate.commodity, desc(LiveRate.scraped_at))
    )
    rates = result.scalars().all()

    rates_serializable = [
        {
            "id": str(r.id),
            "commodity": r.commodity,
            "price_per_kg": float(r.price_per_kg),
            "unit": r.unit,
            "source": r.source,
            "is_indicative": r.is_indicative,
            "scraped_at": r.scraped_at.isoformat(),
        }
        for r in rates
    ]

    if redis_conn:
        await redis_conn.setex("live_rates", 3600, json.dumps(rates_serializable))

    return {"rates": rates_serializable}


@router.get("/chart")
async def get_rate_chart(db: AsyncSession = Depends(get_db)):
    cutoff = datetime.now(timezone.utc) - timedelta(days=14)
    result = await db.execute(
        select(HistoricalRate)
        .where(HistoricalRate.date >= cutoff.date())
        .order_by(HistoricalRate.commodity, HistoricalRate.date)
    )
    rows = result.scalars().all()
    grouped: dict[str, list[dict]] = {}
    for r in rows:
        grouped.setdefault(r.commodity, []).append({
            "date": r.date.isoformat(),
            "price_per_kg": float(r.price_per_kg),
        })
    return {"series": grouped}


@router.get("/historical/{commodity}", response_model=list[HistoricalRateResponse])
async def get_historical_rates(
    commodity: str,
    days: int = Query(30, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    valid = {"cardamom", "black_pepper", "nutmeg", "turmeric"}
    if commodity not in valid:
        raise HTTPException(
            status_code=400,
            detail={"detail": f"Invalid commodity. Must be one of: {', '.join(valid)}", "code": "INVALID_COMMODITY"},
        )

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    result = await db.execute(
        select(HistoricalRate)
        .where(
            HistoricalRate.commodity == commodity,
            HistoricalRate.date >= cutoff.date(),
        )
        .order_by(HistoricalRate.date)
    )
    rates = result.scalars().all()
    return rates
