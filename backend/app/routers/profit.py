import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_role
# PAYMENT_GATE_REMOVED — deduct_token import removed from token_guard
from app.models import User
from app.schemas import ProfitCalculateRequest, ProfitCalculateResponse
from app.services.profit_service import calculate_profit

logger = logging.getLogger("spicyin.profit")

router = APIRouter(prefix="/profit", tags=["profit"])


@router.post("/calculate", response_model=ProfitCalculateResponse)
async def calculate_max_profit(
    body: ProfitCalculateRequest,
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    # PAYMENT_GATE_REMOVED — Previously called deduct_token("max_profit") here.
    # To reinstate token gating on profit calculator:
    #   allowed = await deduct_token(_uuid.UUID(str(current_user.id)), "max_profit", db)
    #   if not allowed: raise HTTPException(status_code=402, detail={...})

    try:
        result = await calculate_profit(
            db,
            commodity=body.commodity,
            yield_qty_kg=body.yield_qty_kg,
            latitude=body.latitude,
            longitude=body.longitude,
            user=current_user,
            sell_window=body.sell_window,
        )
    except Exception as e:
        logger.error(f"Profit calculate error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        )

    return result
