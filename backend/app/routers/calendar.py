from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func, extract
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import datetime, timezone, timedelta

from app.core.database import get_db
from app.core.deps import get_current_user, require_role
from app.models import User, TransactionLog, LiveRate
from app.schemas import (
    CalendarEntryCreate, CalendarEntryUpdate, CalendarEntryResponse,
    CalendarDashboardResponse,
)

router = APIRouter(prefix="/calendar", tags=["calendar"])


@router.get("/dashboard", response_model=CalendarDashboardResponse)
async def get_calendar_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "farmer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Only farmers have a transaction calendar", "code": "NOT_A_FARMER"},
        )

    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    this_month = await db.execute(
        select(func.coalesce(func.sum(TransactionLog.total_revenue), 0))
        .where(
            TransactionLog.farmer_id == current_user.id,
            TransactionLog.sale_date >= month_start.date(),
        )
    )
    this_month_revenue = float(this_month.scalar())

    year_start = now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    this_year = await db.execute(
        select(func.coalesce(func.sum(TransactionLog.total_revenue), 0))
        .where(
            TransactionLog.farmer_id == current_user.id,
            TransactionLog.sale_date >= year_start.date(),
        )
    )
    this_year_revenue = float(this_year.scalar())

    best_spice = await db.execute(
        select(TransactionLog.commodity, func.sum(TransactionLog.total_revenue).label("total"))
        .where(TransactionLog.farmer_id == current_user.id)
        .group_by(TransactionLog.commodity)
        .order_by(func.sum(TransactionLog.total_revenue).desc())
        .limit(1)
    )
    best = best_spice.fetchone()

    avg_realized = await db.execute(
        select(func.coalesce(func.avg(TransactionLog.price_per_kg), 0))
        .where(TransactionLog.farmer_id == current_user.id)
    )
    avg_price = float(avg_realized.scalar())

    latest_rates = await db.execute(
        select(LiveRate.commodity, LiveRate.price_per_kg)
        .distinct(LiveRate.commodity)
        .order_by(LiveRate.commodity, LiveRate.scraped_at.desc())
    )
    rates_map = {r.commodity: float(r.price_per_kg) for r in latest_rates.fetchall()}
    avg_market = sum(rates_map.values()) / len(rates_map) if rates_map else 0

    monthly_data = []
    for i in range(5, -1, -1):
        m = (now.month - i - 1) % 12 + 1
        y = now.year + ((now.month - i - 1) // 12)
        rev_result = await db.execute(
            select(func.coalesce(func.sum(TransactionLog.total_revenue), 0))
            .where(
                TransactionLog.farmer_id == current_user.id,
                extract("year", TransactionLog.sale_date) == y,
                extract("month", TransactionLog.sale_date) == m,
            )
        )
        monthly_data.append({
            "month": f"{y}-{m:02d}",
            "revenue": float(rev_result.scalar()),
        })

    return CalendarDashboardResponse(
        total_revenue_this_month=this_month_revenue,
        total_revenue_this_year=this_year_revenue,
        best_performing_spice=best[0] if best else None,
        avg_price_realized=avg_price,
        avg_market_price=avg_market,
        monthly_revenue=monthly_data,
    )


@router.get("/entries", response_model=list[CalendarEntryResponse])
async def get_entries(
    month: int,
    year: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "farmer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Only farmers have a transaction calendar", "code": "NOT_A_FARMER"},
        )

    result = await db.execute(
        select(TransactionLog)
        .where(
            TransactionLog.farmer_id == current_user.id,
            extract("year", TransactionLog.sale_date) == year,
            extract("month", TransactionLog.sale_date) == month,
        )
        .order_by(TransactionLog.sale_date.desc())
    )
    return result.scalars().all()


@router.post("/entries", response_model=CalendarEntryResponse, status_code=201)
async def create_entry(
    body: CalendarEntryCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "farmer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Only farmers can create calendar entries", "code": "NOT_A_FARMER"},
        )

    from datetime import date as date_type
    if body.sale_date > date_type.today():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Sale date cannot be in the future", "code": "FUTURE_DATE"},
        )

    entry = TransactionLog(
        farmer_id=current_user.id,
        commodity=body.commodity,
        qty_kg=body.qty_kg,
        price_per_kg=body.price_per_kg,
        trader_name=body.trader_name,
        sale_date=body.sale_date,
        notes=body.notes,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return entry


@router.patch("/entries/{entry_id}", response_model=CalendarEntryResponse)
async def update_entry(
    entry_id: str,
    body: CalendarEntryUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    import uuid
    try:
        eid = uuid.UUID(entry_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"detail": "Invalid entry ID", "code": "INVALID_ID"})

    result = await db.execute(
        select(TransactionLog).where(
            TransactionLog.id == eid,
            TransactionLog.farmer_id == current_user.id,
        )
    )
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Entry not found", "code": "ENTRY_NOT_FOUND"},
        )

    update_data = body.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(entry, key, value)

    await db.commit()
    await db.refresh(entry)
    return entry


@router.delete("/entries/{entry_id}", status_code=204)
async def delete_entry(
    entry_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    import uuid
    try:
        eid = uuid.UUID(entry_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"detail": "Invalid entry ID", "code": "INVALID_ID"})

    result = await db.execute(
        select(TransactionLog).where(
            TransactionLog.id == eid,
            TransactionLog.farmer_id == current_user.id,
        )
    )
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Entry not found", "code": "ENTRY_NOT_FOUND"},
        )

    await db.delete(entry)
    await db.commit()
