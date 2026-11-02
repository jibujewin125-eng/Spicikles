import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import feature_gate, require_role
from app.models import ProfitAnalysis, User
from app.schemas import (
    ProfitAnalyseRequest,
    ProfitAnalyseResponse,
    ProfitHistoryItem,
    ProfitTrendsResponse,
)
from app.services import profit_analysis as engine
from app.services.admin_settings import FLAG_FARMER_PROFIT_ANALYSER

logger = logging.getLogger("spicikles.profit")

# The whole tool is gated at router level, so every endpoint - analyse, history,
# trends and the single-analysis read - honours the flag with one declaration.
# Gating only the analysis endpoint would leave the saved history and its
# quantities reachable while the feature was supposedly switched off.
router = APIRouter(
    prefix="/profit",
    tags=["profit"],
    dependencies=[
        Depends(
            feature_gate(
                FLAG_FARMER_PROFIT_ANALYSER,
                message=(
                    "The profit analyser is temporarily unavailable. "
                    "It has been switched off by the platform."
                ),
            )
        )
    ],
)


def _response_from_record(
    record: ProfitAnalysis, result: dict
) -> ProfitAnalyseResponse:
    return ProfitAnalyseResponse(
        id=str(record.id),
        spice=record.spice,
        raw_weight_kg=float(record.raw_weight_kg),
        processed_weight_kg=float(record.processed_weight_kg),
        raw_cost_per_kg=float(record.raw_cost_per_kg),
        selling_price_per_kg=float(record.selling_price_per_kg),
        expected_min_yield=float(record.expected_min_yield)
        if record.expected_min_yield is not None
        else None,
        expected_max_yield=float(record.expected_max_yield)
        if record.expected_max_yield is not None
        else None,
        created_at=record.created_at,
        **result,
    )


async def _get_owned_or_404(
    analysis_id: str, user: User, db: AsyncSession
) -> ProfitAnalysis:
    try:
        aid = uuid.UUID(analysis_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid analysis ID", "code": "INVALID_ID"},
        ) from exc
    result = await db.execute(
        select(ProfitAnalysis).where(
            ProfitAnalysis.id == aid,
            ProfitAnalysis.farmer_id == user.id,
        )
    )
    record = result.scalar_one_or_none()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Analysis not found", "code": "NOT_FOUND"},
        )
    return record


@router.post("/analyse", response_model=ProfitAnalyseResponse, status_code=201)
async def analyse_batch(
    body: ProfitAnalyseRequest,
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    """Analyse a raw-to-processed batch and save it to history.

    All financial figures are recomputed server-side — client-supplied
    totals are never trusted.
    """
    advanced = body.advanced_costs.model_dump() if body.advanced_costs else None
    try:
        result = engine.analyze(
            spice=body.spice,
            raw_weight=body.raw_weight_kg,
            processed_weight=body.processed_weight_kg,
            raw_cost_per_kg=body.raw_cost_per_kg,
            processing_cost=body.processing_cost,
            advanced_costs=advanced,
            selling_price_per_kg=body.selling_price_per_kg,
            expected_min_yield=body.expected_min_yield,
            expected_max_yield=body.expected_max_yield,
        )
    except Exception as e:
        logger.error(f"Profit analyse error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        ) from e

    record = ProfitAnalysis(
        farmer_id=current_user.id,
        spice=body.spice,
        raw_weight_kg=body.raw_weight_kg,
        processed_weight_kg=body.processed_weight_kg,
        raw_cost_per_kg=body.raw_cost_per_kg,
        processing_cost=result["processing_cost"],
        advanced_costs=advanced or {},
        selling_price_per_kg=body.selling_price_per_kg,
        expected_min_yield=body.expected_min_yield,
        expected_max_yield=body.expected_max_yield,
        ratio_x=result["ratio_x"],
        yield_percent=result["yield_percent"],
        total_cost=result["total_cost"],
        revenue=result["revenue"],
        profit=result["profit"],
        profit_margin=result["profit_margin"],
        effective_cost_per_kg=result["effective_cost_per_kg"],
        break_even_price=result["break_even_price"],
        yield_assessment=result["yield_assessment"],
        financial_assessment=result["financial_assessment"],
        overall_assessment=result["overall_assessment"],
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)
    return _response_from_record(record, result)


@router.get("/history", response_model=list[ProfitHistoryItem])
async def get_history(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ProfitAnalysis)
        .where(ProfitAnalysis.farmer_id == current_user.id)
        .order_by(desc(ProfitAnalysis.created_at))
        .limit(limit)
        .offset(offset)
    )
    return result.scalars().all()


@router.get("/trends", response_model=ProfitTrendsResponse)
async def get_trends(
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    """Aggregate yield/profit trends over the farmer's saved batches.

    Only computed from real saved records — empty unless at least one
    batch exists, deltas only with at least two.
    """
    rows = await db.execute(
        select(ProfitAnalysis.yield_percent, ProfitAnalysis.profit)
        .where(ProfitAnalysis.farmer_id == current_user.id)
        .order_by(desc(ProfitAnalysis.created_at))
    )
    records = [(float(y), float(p)) for y, p in rows.all()]
    if not records:
        return ProfitTrendsResponse(batch_count=0)

    yields = [r[0] for r in records]
    profits = [r[1] for r in records]
    resp: dict = {
        "batch_count": len(records),
        "avg_yield_percent": sum(yields) / len(yields),
        "best_yield_percent": max(yields),
        "worst_yield_percent": min(yields),
        "avg_profit": sum(profits) / len(profits),
        "best_profit": max(profits),
    }
    if len(records) >= 2:
        # records are newest-first; compare newest vs average of up to 4 older
        older_yields = yields[1:5]
        older_profits = profits[1:5]
        resp["yield_delta_last5"] = yields[0] - sum(older_yields) / len(older_yields)
        resp["profit_delta_last5"] = profits[0] - sum(older_profits) / len(
            older_profits
        )
    return ProfitTrendsResponse(**resp)


@router.get("/analyses/{analysis_id}", response_model=ProfitAnalyseResponse)
async def get_analysis(
    analysis_id: str,
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    """Recompute + return a single saved batch (for comparison mode)."""
    record = await _get_owned_or_404(analysis_id, current_user, db)
    advanced = record.advanced_costs or None
    result = engine.analyze(
        spice=record.spice,
        raw_weight=float(record.raw_weight_kg),
        processed_weight=float(record.processed_weight_kg),
        raw_cost_per_kg=float(record.raw_cost_per_kg),
        processing_cost=float(record.processing_cost),
        advanced_costs=advanced,
        selling_price_per_kg=float(record.selling_price_per_kg),
        expected_min_yield=float(record.expected_min_yield)
        if record.expected_min_yield is not None
        else None,
        expected_max_yield=float(record.expected_max_yield)
        if record.expected_max_yield is not None
        else None,
    )
    return _response_from_record(record, result)


@router.delete("/analyses/{analysis_id}", status_code=204)
async def delete_analysis(
    analysis_id: str,
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    record = await _get_owned_or_404(analysis_id, current_user, db)
    await db.delete(record)
    await db.commit()
    return None
