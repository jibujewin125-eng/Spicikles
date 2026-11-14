"""Block 6: Rates and rates tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_get_live_rates(client: httpx.AsyncClient):
    """GET /rates/live returns commodity rates."""
    res = await client.get("/rates/live")
    assert res.status_code == 200
    data = res.json()
    assert "rates" in data


@pytest.mark.asyncio
async def test_get_rate_chart(client: httpx.AsyncClient):
    """GET /rates/chart returns chart data."""
    res = await client.get("/rates/chart")
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_get_historical_rates(client: httpx.AsyncClient):
    """GET /rates/historical/{commodity} returns historical data."""
    res = await client.get("/rates/historical/black_pepper")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


@pytest.mark.asyncio
async def test_traders_map_farmers(client: httpx.AsyncClient, farmer_user: dict):
    """GET /traders/map/farmers with required bbox params.

    The endpoint is authenticated on purpose (F-04: anonymous enumeration
    of names and exact coordinates is closed) and the bounding box is
    capped at two degrees per side so the map cannot be tiled world-wide
    (F-31). The test therefore signs in and asks for a small box.
    """
    res = await client.get(
        "/traders/map/farmers",
        params={
            "minLat": 9.0,
            "minLng": 76.0,
            "maxLat": 10.0,
            "maxLng": 77.0,
        },
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_rates_unauthenticated(client: httpx.AsyncClient):
    """Rate endpoints are public (no auth required)."""
    res = await client.get("/rates/live")
    assert res.status_code == 200
