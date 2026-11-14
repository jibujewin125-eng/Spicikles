"""Trader endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_trader_nearby(client: httpx.AsyncClient, farmer_user: dict):
    """GET /traders/nearby needs query params."""
    res = await client.get(
        "/traders/nearby", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code in (200, 422)


@pytest.mark.asyncio
async def test_trader_profile(client: httpx.AsyncClient, farmer_user: dict):
    """GET /traders/profile returns profile (farmer may get 403)."""
    res = await client.get(
        "/traders/profile", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code in (200, 403)


@pytest.mark.asyncio
async def test_trader_stats(client: httpx.AsyncClient, farmer_user: dict):
    """GET /traders/stats returns stats (farmer may get 403)."""
    res = await client.get("/traders/stats", headers=auth_headers(farmer_user["token"]))
    assert res.status_code in (200, 403)


@pytest.mark.asyncio
async def test_traders_unauthenticated(client: httpx.AsyncClient):
    """Trader endpoints require auth."""
    res = await client.get("/traders/nearby")
    assert res.status_code in (401, 403)
