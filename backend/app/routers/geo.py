import logging

from fastapi import APIRouter, Query, Request
from httpx import AsyncClient

from app.core.rate_limiter import check_rate_limit

router = APIRouter(prefix="/geo", tags=["geo"])

logger = logging.getLogger("spicikles.geo")

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

USER_AGENT = "Spicikles/1.0 (https://spicikles.com; contact@spicikles.com)"


@router.get("/search")
async def search_location(
    q: str = Query(..., min_length=2, max_length=200), request: Request = None
):

    # F-18: per-IP rate limit so the backend cannot be abused as a free
    # geocode proxy (Nominatim usage policy requires rate discipline).
    client_ip = request.client.host if request and request.client else "unknown"
    check_rate_limit(f"geo:{client_ip}", max_attempts=30, window_seconds=60)
    if not q.strip():
        return {"results": []}

    try:
        async with AsyncClient(timeout=10, follow_redirects=True) as client:
            resp = await client.get(
                NOMINATIM_URL,
                params={
                    "q": q.strip(),
                    "format": "json",
                    "limit": 5,
                    "addressdetails": 1,
                },
                headers={"User-Agent": USER_AGENT},
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as e:  # noqa: BLE001 — external HTTP geocoding call:
        # network/timeout/parse failures are all equally recoverable here.
        logger.error(f"Nominatim request failed: {e}")
        return {"results": [], "error": "Geocoding service temporarily unavailable"}

    results = []
    for item in data:
        addr = item.get("address", {})
        results.append(
            {
                "display_name": item.get("display_name", ""),
                "lat": item.get("lat"),
                "lon": item.get("lon"),
                "city": addr.get("city")
                or addr.get("town")
                or addr.get("village")
                or addr.get("county", ""),
                "state": addr.get("state", ""),
                "country": addr.get("country", ""),
            }
        )

    return {"results": results}
