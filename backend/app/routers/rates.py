import json
import logging
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.redis import get_redis
from app.models import HistoricalRate, LiveRate, User
from app.schemas import HistoricalRateResponse, LiveRateResponse
from app.services.ai_service import get_commodity_insight

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/rates", tags=["rates"])

_STALE_HOURS = 24


@router.get("/live")
async def get_live_rates(db: AsyncSession = Depends(get_db)):
    redis_conn = await get_redis()
    if redis_conn:
        cached = await redis_conn.get("live_rates")
        if cached:
            try:
                rates_data = json.loads(cached)
            except (json.JSONDecodeError, TypeError):
                rates_data = None
            if rates_data:
                last_updated = max(
                    (r["scraped_at"] for r in rates_data),
                    default=None,
                )
                return {
                    "rates": [LiveRateResponse(**r) for r in rates_data],
                    "last_updated": last_updated,
                }

    now = datetime.now(UTC)
    stale_cutoff = now - timedelta(hours=_STALE_HOURS)

    # One row per commodity: latest scrape wins.
    result = await db.execute(
        select(LiveRate)
        .distinct(LiveRate.commodity)
        .order_by(LiveRate.commodity, desc(LiveRate.scraped_at))
    )
    rates = result.scalars().all()

    # Previous rate per commodity: most recent historical row strictly before the
    # current auction day, so "change vs previous auction day" is meaningful.
    previous_by_commodity: dict[str, float] = {}
    for r in rates:
        prev = await db.execute(
            select(HistoricalRate.price_per_kg)
            .where(
                HistoricalRate.commodity == r.commodity,
                HistoricalRate.date < (r.auction_date or r.scraped_at.date()),
            )
            .order_by(desc(HistoricalRate.date))
            .limit(1)
        )
        previous_by_commodity[r.commodity] = prev.scalar()

    rates_serializable = []
    for r in rates:
        price = float(r.price_per_kg)
        auction_date = r.auction_date or r.scraped_at.date()
        previous = previous_by_commodity.get(r.commodity)
        change_percent = None
        if previous:
            change_percent = round((price - float(previous)) / float(previous) * 100, 1)
        stale = r.is_indicative or r.scraped_at < stale_cutoff
        rates_serializable.append(
            {
                "id": str(r.id),
                "commodity": r.commodity,
                "price_per_kg": price,
                "max_price_per_kg": float(r.max_price_per_kg)
                if r.max_price_per_kg is not None
                else price,
                "unit": r.unit,
                "source": r.source,
                "is_indicative": r.is_indicative,
                "scraped_at": r.scraped_at.isoformat()
                if r.scraped_at
                else now.isoformat(),
                "auction_date": auction_date.isoformat(),
                "previous_price_per_kg": float(previous) if previous else None,
                "change_percent": change_percent,
                "stale": stale,
            }
        )

    if redis_conn:
        await redis_conn.setex("live_rates", 3600, json.dumps(rates_serializable))

    last_updated = max(
        (r["scraped_at"] for r in rates_serializable),
        default=None,
    )

    return {"rates": rates_serializable, "last_updated": last_updated}


@router.get("/chart")
async def get_rate_chart(
    days: int = Query(30, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
):
    cutoff = datetime.now(UTC) - timedelta(days=days)
    result = await db.execute(
        select(HistoricalRate)
        .where(HistoricalRate.date >= cutoff.date())
        .order_by(HistoricalRate.commodity, HistoricalRate.date)
    )
    rows = result.scalars().all()
    grouped: dict[str, list[dict]] = {}
    for r in rows:
        grouped.setdefault(r.commodity, []).append(
            {
                "date": r.date.isoformat(),
                "price_per_kg": float(r.price_per_kg),
            }
        )
    return {"series": grouped}


@router.get("/historical/{commodity}", response_model=list[HistoricalRateResponse])
async def get_historical_rates(
    commodity: str,
    days: int = Query(30, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
):
    valid = {"cardamom", "black_pepper", "nutmeg", "turmeric"}
    if commodity not in valid:
        raise HTTPException(
            status_code=400,
            detail={
                "detail": f"Invalid commodity. Must be one of: {', '.join(valid)}",
                "code": "INVALID_COMMODITY",
            },
        )

    cutoff = datetime.now(UTC) - timedelta(days=days)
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


class AIInsightRequest(BaseModel):
    commodity: str


class AIInsightResponse(BaseModel):
    overview: str | None = None
    change_percent: float = 0
    trend: str = "stable"
    low: float = 0
    high: float = 0
    avg: float = 0


@router.post("/ai-insight")
async def get_ai_insight(
    body: AIInsightRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.core.rate_limiter import check_rate_limit

    # F-18: LLM calls cost money — per-user rate limit + Redis cache.
    check_rate_limit(
        f"ai-insight:{current_user.id}", max_attempts=10, window_seconds=3600
    )
    valid = {"cardamom", "black_pepper", "nutmeg", "turmeric"}
    if body.commodity not in valid:
        raise HTTPException(
            status_code=400, detail={"detail": f"Invalid commodity: {body.commodity}"}
        )

    redis_conn = await get_redis()
    cache_key = f"ai-insight:{body.commodity}"
    if redis_conn:
        try:
            cached = await redis_conn.get(cache_key)
            if cached:
                import json as _json

                data = _json.loads(cached)
                return AIInsightResponse(**data)
        except Exception:  # noqa: BLE001 — cache is best-effort; a deserialised
            # or stale payload is worth skipping silently, not 500ing the route.
            logger.warning("AI insight cache read failed", exc_info=True)

    cutoff = datetime.now(UTC) - timedelta(days=30)
    result = await db.execute(
        select(HistoricalRate)
        .where(
            HistoricalRate.commodity == body.commodity,
            HistoricalRate.date >= cutoff.date(),
        )
        .order_by(HistoricalRate.date)
    )
    rows = result.scalars().all()

    live_result = await db.execute(
        select(LiveRate)
        .where(LiveRate.commodity == body.commodity)
        .order_by(desc(LiveRate.scraped_at))
        .limit(1)
    )
    live = live_result.scalar_one_or_none()
    current_price = float(live.price_per_kg) if live else 0

    historical = [
        {"date": r.date.isoformat(), "price_per_kg": float(r.price_per_kg)}
        for r in rows
    ]

    prices = [h["price_per_kg"] for h in historical]
    low = min(prices) if prices else 0
    high = max(prices) if prices else 0
    avg = (sum(prices) / len(prices)) if prices else 0
    change_pct = (
        ((prices[-1] - prices[0]) / prices[0] * 100)
        if len(prices) > 1 and prices[0] != 0
        else 0
    )
    trend = "up" if change_pct > 1 else "down" if change_pct < -1 else "stable"

    overview = await get_commodity_insight(body.commodity, current_price, historical)

    resp = AIInsightResponse(
        overview=overview,
        change_percent=round(change_pct, 1),
        trend=trend,
        low=round(low, 2),
        high=round(high, 2),
        avg=round(avg, 2),
    )
    if redis_conn:
        try:
            import json as _json

            await redis_conn.setex(cache_key, 3600, _json.dumps(resp.model_dump()))
        except Exception:  # noqa: BLE001 — cache write is best-effort; a failed
            # write must not fail the response that was just computed.
            logger.warning("AI insight cache write failed", exc_info=True)
    return resp
