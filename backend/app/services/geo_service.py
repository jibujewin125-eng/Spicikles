import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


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
    result = await db.execute(query, {
        "farmer_lat": farmer_lat,
        "farmer_lng": farmer_lng,
        "trader_id": trader_id,
    })
    row = result.fetchone()
    return float(row[0]) if row and row[0] is not None else None


async def find_nearby_traders(
    db: AsyncSession,
    lat: float,
    lng: float,
    radius_km: float = 100,
    commodity: str | None = None,
) -> list[dict]:
    if commodity is not None:
        query = text("""
            SELECT
                t.id,
                t.store_name,
                t.verified,
                t.zone,
                t.address,
                t.contact_phone,
                ST_Distance(
                    ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                    t.location
                ) / 1000.0 AS distance_km,
                ST_Y(t.location::geometry) AS latitude,
                ST_X(t.location::geometry) AS longitude,
                tb.id AS bid_id,
                tb.commodity,
                tb.bid_price_per_kg,
                tb.active_until
            FROM traders t
            JOIN trader_bids tb ON tb.trader_id = t.id
            WHERE t.verified = true
              AND t.location IS NOT NULL
              AND ST_DWithin(
                  ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                  t.location,
                  :radius
              )
              AND tb.active_until > NOW()
              AND tb.commodity = :commodity
            ORDER BY distance_km ASC
        """)
        result = await db.execute(query, {
            "lat": lat,
            "lng": lng,
            "radius": radius_km * 1000,
            "commodity": commodity,
        })
    else:
        query = text("""
            SELECT
                t.id,
                t.store_name,
                t.verified,
                t.zone,
                t.address,
                t.contact_phone,
                ST_Distance(
                    ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                    t.location
                ) / 1000.0 AS distance_km,
                ST_Y(t.location::geometry) AS latitude,
                ST_X(t.location::geometry) AS longitude,
                tb.id AS bid_id,
                tb.commodity,
                tb.bid_price_per_kg,
                tb.active_until
            FROM traders t
            JOIN trader_bids tb ON tb.trader_id = t.id
            WHERE t.verified = true
              AND t.location IS NOT NULL
              AND ST_DWithin(
                  ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                  t.location,
                  :radius
              )
              AND tb.active_until > NOW()
            ORDER BY distance_km ASC
        """)
        result = await db.execute(query, {
            "lat": lat,
            "lng": lng,
            "radius": radius_km * 1000,
        })
    rows = result.fetchall()
    return [dict(row._mapping) for row in rows]
