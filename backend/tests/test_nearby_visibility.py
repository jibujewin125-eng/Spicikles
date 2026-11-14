"""Map visibility: a verified trader who shared a location stays discoverable
even without an active bid.

Regression suite for a real product bug: ``/traders/nearby`` INNER JOINed
``trader_bids`` with ``active_until > NOW()``, so a trader who set a city
location but had no live bid could never appear on the map — no amount of
refreshing helped. These tests exercise the SQL visibility contract directly
through the same async engine the API uses (no auth, rate limits or external
geocoding), and clean up every row they create.
"""

import uuid
from contextlib import asynccontextmanager

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.services.geo_service import find_nearby_traders

# Munnar, Kerala — the same coarse cell a "type your city" trader would get.
MUNNAR = (10.09, 77.06)


@asynccontextmanager
async def _session():
    """A short-lived engine per test.

    pytest-asyncio gives every test its own event loop; a module-global async
    engine would keep pooled asyncpg connections created on a loop that is
    already closed.
    """
    engine = create_async_engine(
        settings.database_url,
        poolclass=NullPool,
        connect_args={"statement_cache_size": 0},
    )
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with factory() as session:
            yield session
    finally:
        await engine.dispose()


def _email() -> str:
    return f"nearby_test_{uuid.uuid4().hex[:10]}@test-nearby.invalid"


def _public_id() -> str:
    return uuid.uuid4().hex[:16]


async def _insert_trader(
    session,
    *,
    verified: bool = True,
    with_location: bool = True,
    discoverable: bool | None = True,
    city: str = "Munnar",
) -> tuple[uuid.UUID, uuid.UUID]:
    """Insert a trader profile (and privacy row) for one test case."""
    user_id = uuid.uuid4()
    trader_id = uuid.uuid4()
    await session.execute(
        text(
            """
            INSERT INTO users
                (id, email, password_hash, name, role, is_active,
                 two_factor_enabled, token_version)
            VALUES
                (:id, :email, 'not-a-real-hash', 'Nearby Test Trader', 'trader',
                 true, false, 0)
            """
        ),
        {"id": user_id, "email": _email()},
    )
    location_sql = (
        "ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography"
        if with_location
        else "NULL"
    )
    await session.execute(
        text(
            f"""
            INSERT INTO traders (
                id, user_id, store_name, verified, verification_status, location,
                location_method, manual_city, manual_state, manual_country,
                location_updated_at
            ) VALUES (
                :id, :user_id, 'Nearby Test Trader', :verified, :verification_status,
                {location_sql}, 'city', :city, 'Kerala', 'India', now()
            )
            """
        ),
        {
            "id": trader_id,
            "user_id": user_id,
            "verified": verified,
            "verification_status": "approved" if verified else "pending",
            "city": city,
            "lat": MUNNAR[0],
            "lng": MUNNAR[1],
        },
    )
    if discoverable is not None:
        await session.execute(
            text(
                """
                INSERT INTO privacy_settings
                    (user_id, profile_discoverable, show_approximate_location,
                     contact_permissions)
                VALUES (:user_id, :discoverable, true, 'relevant')
                """
            ),
            {"user_id": user_id, "discoverable": discoverable},
        )
    return user_id, trader_id


async def _insert_bid(
    session,
    trader_id: uuid.UUID,
    *,
    commodity: str,
    price: float,
    active_until_sql: str,
) -> uuid.UUID:
    bid_id = uuid.uuid4()
    await session.execute(
        text(
            f"""
            INSERT INTO trader_bids
                (id, public_id, trader_id, commodity, bid_price_per_kg, active_until)
            VALUES (:id, :public_id, :trader_id, :commodity, :price, {active_until_sql})
            """
        ),
        {
            "id": bid_id,
            "public_id": _public_id(),
            "trader_id": trader_id,
            "commodity": commodity,
            "price": price,
        },
    )
    return bid_id


async def _cleanup(user_ids: list[uuid.UUID]) -> None:
    """Delete test rows in a fresh transaction (the test session may be aborted)."""
    if not user_ids:
        return
    async with _session() as session:
        for user_id in user_ids:
            await session.execute(
                text("DELETE FROM users WHERE id = :id"), {"id": user_id}
            )
        await session.commit()


@pytest.mark.asyncio
async def test_verified_trader_without_bid_is_on_the_map():
    """Sharing a location is enough: no active bid required."""
    created: list[uuid.UUID] = []
    async with _session() as session:
        try:
            user_id, trader_id = await _insert_trader(session)
            created.append(user_id)
            await session.commit()

            rows = await find_nearby_traders(session, *MUNNAR, radius_km=50)
            mine = [r for r in rows if r["id"] == trader_id]

            assert len(mine) == 1, (
                "a verified trader with a location must be discoverable"
            )
            assert mine[0]["commodity"] is None
            assert mine[0]["bid_price_per_kg"] is None
            assert mine[0]["bid_active"] is None  # no bid row at all
        finally:
            await _cleanup(created)


@pytest.mark.asyncio
async def test_expired_bid_does_not_hide_the_trader():
    """An expired bid is still a location-bearing trader — visible, no live price."""
    created: list[uuid.UUID] = []
    async with _session() as session:
        try:
            user_id, trader_id = await _insert_trader(session)
            created.append(user_id)
            await _insert_bid(
                session,
                trader_id,
                commodity="cardamom",
                price=1500,
                active_until_sql="NOW() - interval '2 days'",
            )
            await session.commit()

            rows = await find_nearby_traders(session, *MUNNAR, radius_km=50)
            mine = [r for r in rows if r["id"] == trader_id]

            assert len(mine) == 1
            assert mine[0]["commodity"] == "cardamom"
            assert mine[0]["bid_active"] is False
        finally:
            await _cleanup(created)


@pytest.mark.asyncio
async def test_one_row_per_trader_picks_the_best_bid():
    """Two live bids used to duplicate the marker; LATERAL returns one row."""
    created: list[uuid.UUID] = []
    async with _session() as session:
        try:
            user_id, trader_id = await _insert_trader(session)
            created.append(user_id)
            await _insert_bid(
                session,
                trader_id,
                commodity="pepper",
                price=1100,
                active_until_sql="NOW() + interval '1 day'",
            )
            await _insert_bid(
                session,
                trader_id,
                commodity="cardamom",
                price=1600,
                active_until_sql="NOW() + interval '3 days'",
            )
            await session.commit()

            rows = await find_nearby_traders(session, *MUNNAR, radius_km=50)
            mine = [r for r in rows if r["id"] == trader_id]

            assert len(mine) == 1, "one marker per trader, regardless of bid count"
            # Active-first, then latest expiry.
            assert mine[0]["commodity"] == "cardamom"
            assert mine[0]["bid_active"] is True
        finally:
            await _cleanup(created)


@pytest.mark.asyncio
async def test_unverified_undiscoverable_and_locationless_traders_stay_hidden():
    """The privacy/verification half of the contract is unchanged."""
    created: list[uuid.UUID] = []
    async with _session() as session:
        try:
            unverified_user, unverified_trader = await _insert_trader(
                session, verified=False
            )
            hidden_user, hidden_trader = await _insert_trader(
                session, discoverable=False
            )
            locationless_user, locationless_trader = await _insert_trader(
                session, with_location=False
            )
            created.extend([unverified_user, hidden_user, locationless_user])
            await session.commit()

            rows = await find_nearby_traders(session, *MUNNAR, radius_km=50)
            visible_ids = {r["id"] for r in rows}

            assert unverified_trader not in visible_ids
            assert hidden_trader not in visible_ids
            assert locationless_trader not in visible_ids
        finally:
            await _cleanup(created)
