from fastapi import APIRouter, Depends

from app.core.deps import get_current_user
from app.models import User
from app.services.scraper_service import get_all_scrapers_health, check_data_freshness

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/scraper-health")
async def scraper_health(
    current_user: User = Depends(get_current_user),
):
    """Return health status of all scrapers including circuit breaker state."""
    if current_user.role != "admin":
        return {"detail": "Forbidden", "code": "FORBIDDEN"}

    health = get_all_scrapers_health()
    freshness = await check_data_freshness()

    return {
        "scrapers": health,
        "data_freshness": freshness,
    }
