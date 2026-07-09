import logging
import uuid as _uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_role
from app.middleware.token_guard import deduct_token
from app.models import User
from app.schemas import ProfitCalculateRequest, ProfitCalculateResponse
from app.services.profit_service import calculate_profit

logger = logging.getLogger("ispice.profit")

router = APIRouter(prefix="/profit", tags=["profit"])


@router.post("/calculate", response_model=ProfitCalculateResponse)
async def calculate_max_profit(
    body: ProfitCalculateRequest,
    current_user: User = Depends(require_role("farmer")),
    db: AsyncSession = Depends(get_db),
):
    allowed = await deduct_token(_uuid.UUID(str(current_user.id)), "max_profit", db)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "detail": "This feature requires a premium subscription or available tokens.",
                "code": "TOKEN_EXHAUSTED",
                "upgrade_required": True,
            },
        )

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
