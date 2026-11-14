"""Block 4: Settings endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_get_user_settings(client: httpx.AsyncClient, farmer_user: dict):
    """GET /settings/user returns user preferences."""
    res = await client.get("/settings/user", headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 200
    data = res.json()
    assert "preferred_commodities" in data
    assert "theme" in data
    assert "language" in data


@pytest.mark.asyncio
async def test_update_user_settings(client: httpx.AsyncClient, farmer_user: dict):
    """PATCH /settings/user updates preferences."""
    res = await client.patch(
        "/settings/user",
        json={"theme": "dark"},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200
    assert res.json()["updated"] is True


@pytest.mark.asyncio
async def test_get_notifications_preferences(
    client: httpx.AsyncClient, farmer_user: dict
):
    """GET /notifications/preferences returns notification prefs."""
    res = await client.get(
        "/notifications/preferences", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_update_notifications_preferences(
    client: httpx.AsyncClient, farmer_user: dict
):
    """PATCH /notifications/preferences updates prefs."""
    res = await client.patch(
        "/notifications/preferences",
        json={"price_alerts": False},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_get_sessions(client: httpx.AsyncClient, farmer_user: dict):
    """GET /settings/sessions lists active sessions."""
    res = await client.get(
        "/settings/sessions", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_get_privacy_settings(client: httpx.AsyncClient, farmer_user: dict):
    """GET /settings/privacy returns privacy settings."""
    res = await client.get(
        "/settings/privacy", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_update_privacy_settings(client: httpx.AsyncClient, farmer_user: dict):
    """PATCH /settings/privacy updates privacy."""
    res = await client.patch(
        "/settings/privacy",
        json={"show_location": False},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_settings_unauthenticated(client: httpx.AsyncClient):
    """Settings endpoints require auth."""
    res = await client.get("/settings/user")
    assert res.status_code in (401, 403)
