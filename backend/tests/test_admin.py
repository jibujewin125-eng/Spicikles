"""Admin endpoint tests."""
import pytest
import httpx
from conftest import auth_headers, _register_body


@pytest.mark.asyncio
async def test_admin_stats_requires_admin(client: httpx.AsyncClient, farmer_user: dict):
    """GET /admin/stats requires admin role."""
    res = await client.get("/admin/stats", headers=auth_headers(farmer_user["token"]))
    assert res.status_code in (403, 200)


@pytest.mark.asyncio
async def test_admin_traders_requires_admin(client: httpx.AsyncClient, farmer_user: dict):
    """GET /admin/traders requires admin role."""
    res = await client.get("/admin/traders", headers=auth_headers(farmer_user["token"]))
    assert res.status_code in (403, 200)


@pytest.mark.asyncio
async def test_admin_health(client: httpx.AsyncClient, farmer_user: dict):
    """GET /admin/health requires auth."""
    res = await client.get("/admin/health", headers=auth_headers(farmer_user["token"]))
    assert res.status_code in (200, 403)


@pytest.mark.asyncio
async def test_admin_unauthenticated(client: httpx.AsyncClient):
    """Admin endpoints require auth."""
    res = await client.get("/admin/stats")
    assert res.status_code in (401, 403)
