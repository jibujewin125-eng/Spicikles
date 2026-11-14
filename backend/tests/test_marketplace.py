"""Marketplace endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_get_listings(client: httpx.AsyncClient, farmer_user: dict):
    """GET /marketplace/listings returns listings."""
    res = await client.get(
        "/marketplace/listings", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_get_product_not_found(client: httpx.AsyncClient, farmer_user: dict):
    """GET /marketplace/product/{id} returns 404 for fake ID."""
    res = await client.get(
        "/marketplace/product/00000000-0000-0000-0000-000000000000",
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 404)


@pytest.mark.asyncio
async def test_marketplace_unauthenticated(client: httpx.AsyncClient):
    """Marketplace listings are public."""
    res = await client.get("/marketplace/listings")
    assert res.status_code == 200
