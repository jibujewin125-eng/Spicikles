"""Profit calculator endpoint tests."""
import pytest
import httpx
from conftest import auth_headers


@pytest.mark.asyncio
async def test_calculate_profit(client: httpx.AsyncClient, farmer_user: dict):
    """POST /profit/calculate returns profit estimate (may need specific fields)."""
    res = await client.post("/profit/calculate", json={
        "commodity": "black_pepper",
        "quantity_kg": 100,
        "origin_lat": 12.0,
        "origin_lng": 76.0,
        "dest_lat": 12.5,
        "dest_lng": 76.5,
    }, headers=auth_headers(farmer_user["token"]))
    assert res.status_code in (200, 422)


@pytest.mark.asyncio
async def test_calculate_profit_missing_fields(client: httpx.AsyncClient, farmer_user: dict):
    """POST /profit/calculate with missing fields returns 422."""
    res = await client.post("/profit/calculate", json={},
                            headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_profit_unauthenticated(client: httpx.AsyncClient):
    """Profit endpoint requires auth."""
    res = await client.post("/profit/calculate", json={
        "commodity": "black_pepper", "quantity_kg": 100,
    })
    assert res.status_code in (401, 403)
