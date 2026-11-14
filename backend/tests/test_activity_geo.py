"""Activity and geo search endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_activity_log(client: httpx.AsyncClient, farmer_user: dict):
    """GET /activity returns activity log."""
    res = await client.get("/activity", headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_geo_search(client: httpx.AsyncClient, farmer_user: dict):
    """GET /geo/search returns geo results."""
    res = await client.get(
        "/geo/search?q=Kerala", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_activity_unauthenticated(client: httpx.AsyncClient):
    """Activity endpoint requires auth."""
    res = await client.get("/activity")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_geo_unauthenticated(client: httpx.AsyncClient):
    """Geo search endpoint is public."""
    res = await client.get("/geo/search?q=test")
    assert res.status_code == 200
