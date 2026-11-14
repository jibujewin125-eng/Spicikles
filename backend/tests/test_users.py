"""User profile endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_user_profile(client: httpx.AsyncClient, farmer_user: dict):
    """GET /users/profile returns user profile."""
    res = await client.get("/users/profile", headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_user_expressions(client: httpx.AsyncClient, farmer_user: dict):
    """GET /users/expressions returns expressions."""
    res = await client.get(
        "/users/expressions", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_user_transactions(client: httpx.AsyncClient, farmer_user: dict):
    """GET /users/transactions returns transactions."""
    res = await client.get(
        "/users/transactions", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_user_update_profile(client: httpx.AsyncClient, farmer_user: dict):
    """PATCH /users/profile updates profile."""
    res = await client.patch(
        "/users/profile",
        json={"name": "UpdatedName"},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_users_unauthenticated(client: httpx.AsyncClient):
    """User endpoints require auth."""
    res = await client.get("/users/profile")
    assert res.status_code in (401, 403)
