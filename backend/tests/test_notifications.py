"""Notifications endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_get_notifications(client: httpx.AsyncClient, farmer_user: dict):
    """GET /notifications returns notification list."""
    res = await client.get("/notifications", headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 200
    data = res.json()
    assert "notifications" in data or isinstance(data, list)


@pytest.mark.asyncio
async def test_get_unread_count(client: httpx.AsyncClient, farmer_user: dict):
    """GET /notifications/unread-count returns count."""
    res = await client.get(
        "/notifications/unread-count", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200
    assert "count" in res.json()


@pytest.mark.asyncio
async def test_read_all_notifications(client: httpx.AsyncClient, farmer_user: dict):
    """PATCH /notifications/read-all marks all as read."""
    res = await client.patch(
        "/notifications/read-all", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_notifications_unauthenticated(client: httpx.AsyncClient):
    """Notifications endpoints require auth."""
    res = await client.get("/notifications")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_cleanup_notifications(client: httpx.AsyncClient, farmer_user: dict):
    """POST /notifications/cleanup cleans old notifications (admin only)."""
    res = await client.post(
        "/notifications/cleanup", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code in (200, 403)
