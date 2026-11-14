"""Analytics endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_analytics_overview(client: httpx.AsyncClient, farmer_user: dict):
    """GET /analytics/overview returns overview data."""
    res = await client.get(
        "/analytics/overview", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_analytics_sales(client: httpx.AsyncClient, farmer_user: dict):
    """GET /analytics/sales returns sales data."""
    res = await client.get(
        "/analytics/sales", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_analytics_recommendations(client: httpx.AsyncClient, farmer_user: dict):
    """GET /analytics/recommendations returns recommendations."""
    res = await client.get(
        "/analytics/recommendations", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_analytics_unauthenticated(client: httpx.AsyncClient):
    """Analytics endpoints require auth."""
    res = await client.get("/analytics/overview")
    assert res.status_code in (401, 403)
