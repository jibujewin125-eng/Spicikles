import logging
import time
import uuid

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger("spicikles.geo")


async def calculate_distance(
    db: AsyncSession,
    farmer_lat: float,
    farmer_lng: float,
    trader_id: uuid.UUID,
) -> float | None:
    query = text("""
        SELECT ST_Distance(
            ST_SetSRID(ST_MakePoint(:farmer_lng, :farmer_lat), 4326)::geography,
            location
        ) / 1000.0 AS distance_km
        FROM traders
        WHERE id = :trader_id AND location IS NOT NULL
    """)
    result = await db.execute(
        query,
        {
            "farmer_lat": farmer_lat,
            "farmer_lng": farmer_lng,
            "trader_id": trader_id,
        },
    )
    row = result.fetchone()
    return float(row[0]) if row and row[0] is not None else None


async def find_nearby_traders(
    db: AsyncSession,
    lat: float,
    lng: float,
    radius_km: float = 20,
    commodity: str | None = None,
) -> list[dict]:
    """Verified traders with a location within ``radius_km`` of a point.

    A bid is OPTIONAL here: the map's contract is "a trader who chose to share
    a buying location is discoverable", not "only traders buying right now".
    Requiring an active bid made traders who set a location but had no live bid
    invisible — the opposite of what sharing a location means.

    When a trader does have bids, the best one rides along (active first, then
    latest) via LATERAL, so the public API can show a live price when there is
    one and a clear "no active bid" state otherwise. LATERAL also guarantees
    ONE row per trader — a trader with several active bids used to be returned
    several times and rendered as duplicate markers.

    The single query still carries everything the location-safety contract
    needs: the stored method ('pin' vs 'city'), the curated place names, WHEN
    the location was last touched, and the privacy toggles — a non-discoverable
    trader is filtered out inside SQL, so their presence cannot even be
    inferred from the response.
    """
    commodity_filter = (
        "\n              AND b.commodity = :commodity" if commodity is not None else ""
    )
    commodity_where = (
        "\n          AND tb.id IS NOT NULL" if commodity is not None else ""
    )
    params: dict = {"lat": lat, "lng": lng, "radius": radius_km * 1000}
    if commodity is not None:
        params["commodity"] = commodity

    query = text(f"""
        SELECT
            t.id,
            t.store_name,
            t.verified,
            t.zone,
            t.address,
            t.location_method,
            t.manual_city,
            t.manual_state,
            t.manual_country,
            t.manual_landmark_note,
            t.location_updated_at,
            COALESCE(ps.show_approximate_location, true) AS show_approximate_location,
            ST_Distance(
                ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                t.location
            ) / 1000.0 AS distance_km,
            ST_Y(t.location::geometry) AS latitude,
            ST_X(t.location::geometry) AS longitude,
            tb.id AS bid_id,
            tb.commodity,
            tb.bid_price_per_kg,
            tb.active_until,
            (tb.active_until > NOW()) AS bid_active
        FROM traders t
        LEFT JOIN LATERAL (
            SELECT b.id, b.commodity, b.bid_price_per_kg, b.active_until
            FROM trader_bids b
            WHERE b.trader_id = t.id{commodity_filter}
            ORDER BY (b.active_until > NOW()) DESC, b.active_until DESC, b.created_at DESC
            LIMIT 1
        ) tb ON TRUE
        LEFT JOIN privacy_settings ps ON ps.user_id = t.user_id
        WHERE t.verified = true
          AND t.location IS NOT NULL
          AND (ps.profile_discoverable IS NULL OR ps.profile_discoverable = TRUE)
          AND ST_DWithin(
              ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
              t.location,
              :radius
          ){commodity_where}
        ORDER BY distance_km ASC
    """)
    result = await db.execute(query, params)
    rows = result.fetchall()
    return [dict(row._mapping) for row in rows]


# ---------------------------------------------------------------------------
# City resolution (the manual "type your city" location flow)
# ---------------------------------------------------------------------------

# City names are resolved SERVER-SIDE so the browser never gets the chance to
# submit coordinates. Results are cached by lowercase query for a day: a
# city's centroid does not change within a day, and Nominatim's usage policy
# asks for rate discipline.

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_USER_AGENT = "Spicikles/1.0 (https://spicikles.com; contact@spicikles.com)"

_CITY_CACHE_TTL_SECONDS = 24 * 60 * 60
_CITY_CACHE_MAX_ENTRIES = 500
_city_cache: dict[str, tuple[float, dict | None]] = {}


class CityLookupError(Exception):
    """Nominatim itself was unreachable — an infrastructure failure, retryable."""


class CityNotFoundError(Exception):
    """Nominatim answered, but nothing recognisable as a named place came back."""


def coarse_point(lat: float, lon: float) -> tuple[float, float]:
    """Round to a ~1.1 km grid cell (2 decimal places).

    This rounding is the whole point of the city-level flow: precision is
    discarded BEFORE anything is stored, so it cannot leak later.
    """
    return round(float(lat), 2), round(float(lon), 2)


def _remember_city(key: str, value: dict | None) -> None:
    _city_cache[key] = (time.monotonic(), value)
    while len(_city_cache) > _CITY_CACHE_MAX_ENTRIES:
        _city_cache.pop(next(iter(_city_cache)))


async def resolve_city(query: str) -> dict:
    """Resolve a typed city name to canonical place names + a coarse centroid.

    Calls Nominatim with the platform's contact User-Agent (usage policy),
    prefers results with an explicit city/town/village name, and caches per
    query for a day. Raises CityNotFoundError (bad input) or CityLookupError
    (geocoder unreachable) — the router maps these to client-visible codes.
    """
    key = query.strip().lower()
    now = time.monotonic()

    cached = _city_cache.get(key)
    if cached is not None and now - cached[0] < _CITY_CACHE_TTL_SECONDS:
        if cached[1] is None:
            raise CityNotFoundError(query)
        return dict(cached[1])

    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=True) as client:
            resp = await client.get(
                NOMINATIM_URL,
                params={
                    "q": query.strip(),
                    "format": "json",
                    "limit": 5,
                    "addressdetails": 1,
                },
                headers={"User-Agent": NOMINATIM_USER_AGENT},
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        logger.error(f"City resolution failed for {query!r}: {exc}")
        raise CityLookupError(str(exc)) from exc

    chosen: dict | None = None
    for item in data or []:
        addr = item.get("address") or {}
        place = (
            addr.get("city")
            or addr.get("town")
            or addr.get("village")
            or addr.get("county")
            or ""
        )
        if not place:
            continue
        try:
            lat = float(item["lat"])
            lon = float(item["lon"])
        except (KeyError, TypeError, ValueError):
            continue
        chosen = {
            "display_name": item.get("display_name") or "",
            "city": place,
            "state": addr.get("state") or "",
            "country": addr.get("country") or "",
            "lat": lat,
            "lon": lon,
        }
        break

    if chosen is None:
        _remember_city(key, None)
        raise CityNotFoundError(query)

    _remember_city(key, chosen)
    return chosen
