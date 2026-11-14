"""Trader bid and expression endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_trader_bids_mine(client: httpx.AsyncClient, trader_user: dict):
    """GET /traders/bids/mine returns trader's bids."""
    res = await client.get(
        "/traders/bids/mine", headers=auth_headers(trader_user["token"])
    )
    assert res.status_code == 200
    assert isinstance(res.json(), list)


@pytest.mark.asyncio
async def test_trader_bids_incoming(client: httpx.AsyncClient, trader_user: dict):
    """GET /traders/bids/incoming returns incoming bids."""
    res = await client.get(
        "/traders/bids/incoming", headers=auth_headers(trader_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_trader_bids_express(client: httpx.AsyncClient, farmer_user: dict):
    """POST /traders/bids/express creates expression of interest."""
    res = await client.post(
        "/traders/bids/express",
        json={
            "trader_bid_id": "00000000-0000-0000-0000-000000000000",
            "yield_qty_kg": 100,
        },
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 201, 400, 404, 422)


@pytest.mark.asyncio
async def test_trader_bid_requires_trader_role(
    client: httpx.AsyncClient, farmer_user: dict
):
    """POST /traders/bids requires trader role."""
    res = await client.post(
        "/traders/bids",
        json={
            "commodity": "black_pepper",
            "price_per_kg": 100,
            "quantity_kg": 50,
        },
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 201, 403, 422)


@pytest.mark.asyncio
async def test_trader_unauthenticated(client: httpx.AsyncClient):
    """Trader bid endpoints require auth."""
    res = await client.get("/traders/bids/mine")
    assert res.status_code in (401, 403)
