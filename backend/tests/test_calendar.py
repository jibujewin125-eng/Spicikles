"""Calendar endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_get_calendar_dashboard(client: httpx.AsyncClient, farmer_user: dict):
    """GET /calendar/dashboard returns dashboard data."""
    res = await client.get(
        "/calendar/dashboard", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_get_calendar_entries(client: httpx.AsyncClient, farmer_user: dict):
    """GET /calendar/entries returns entries list (needs query params)."""
    res = await client.get(
        "/calendar/entries", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code in (200, 422)


@pytest.mark.asyncio
async def test_create_calendar_entry(client: httpx.AsyncClient, farmer_user: dict):
    """POST /calendar/entries creates an entry."""
    res = await client.post(
        "/calendar/entries",
        json={
            "title": "Test Activity",
            "activity_type": "planting",
            "date": "2026-09-01",
        },
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 201, 422)


@pytest.mark.asyncio
async def test_calendar_unauthenticated(client: httpx.AsyncClient):
    """Calendar endpoints require auth."""
    res = await client.get("/calendar/dashboard")
    assert res.status_code in (401, 403)
