from fastapi import APIRouter, Depends

from app.core.deps import require_permission
from app.core.permissions import HEALTH_READ
from app.services.scraper_service import get_all_scrapers_health, check_data_freshness

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/scraper-health")
async def scraper_health(
    ctx=Depends(require_permission(HEALTH_READ)),
):
    """Health status of every scraper, including circuit breaker state.

    Previously this returned HTTP 200 with a Forbidden body for non-admins,
    which meant a caller could not distinguish a refusal from real data by
    looking at the status code. It now raises 403 through the shared permission
    guard like every other administrative endpoint.
    """
    health = get_all_scrapers_health()
    freshness = await check_data_freshness()

    return {
        "scrapers": health,
        "data_freshness": freshness,
    }
