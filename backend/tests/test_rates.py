"""Block 6: Rates and rates tests."""
import pytest
import httpx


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
async def test_traders_map_farmers(client: httpx.AsyncClient):
    """GET /traders/map/farmers with required bbox params."""
    res = await client.get("/traders/map/farmers", params={
        "minLat": 8.0, "minLng": 76.0, "maxLat": 13.0, "maxLng": 78.0,
    })
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_rates_unauthenticated(client: httpx.AsyncClient):
    """Rate endpoints are public (no auth required)."""
    res = await client.get("/rates/live")
    assert res.status_code == 200
