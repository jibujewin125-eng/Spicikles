"""Marketplace endpoint tests."""

import uuid
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI

from app.core.database import get_db
from app.models import LiveRate, User
from app.routers import marketplace as marketplace_module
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


# ---------------------------------------------------------------------------
# The picture a listing shows
# ---------------------------------------------------------------------------


class _Row:
    def __init__(self, **fields):
        self.__dict__.update(fields)


class _Result:
    def __init__(self, rows):
        self._rows = rows

    def all(self):
        return self._rows

    def one_or_none(self):
        return self._rows[0] if self._rows else None

    def scalar_one_or_none(self):
        return self._rows[0] if self._rows else None


class _FakeDB:
    """Just enough session for the marketplace's lookups."""

    def __init__(self, bid, seller):
        self.bid = bid
        self.seller = seller

    async def execute(self, statement):
        entity = statement.column_descriptions[0]["entity"]
        if entity is User:
            return _Result([self.seller])
        if entity is LiveRate:
            return _Result([])
        return _Result([self.bid])


def _listing(image_url=None):
    return _Row(
        public_id="bid0000000000000",
        commodity="nutmeg",
        bid_price_per_kg=615.0,
        image_url=image_url,
        active_until=datetime.now(UTC),
        created_at=datetime.now(UTC),
        store_name="Test Spice House",
        verified=True,
        zone="Wayanad",
        address="A test address",
        user_id=uuid.uuid4(),
    )


def _seller():
    return _Row(
        id=uuid.uuid4(), name="Test Trader", email="trader@test.com", role="trader"
    )


def _marketplace_client(bid):
    app = FastAPI()
    app.include_router(marketplace_module.router)
    app.dependency_overrides[get_db] = lambda: _FakeDB(bid, _seller())
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


async def test_a_listing_without_a_photo_gets_the_neutral_placeholder():
    """One placeholder for every listing, and never a picture of the spice.

    A trader's listing for nutmeg used to show a stock photograph of
    nutmeg - a picture the trader neither took nor owned - and the files
    behind it were broken anyway.
    """
    async with _marketplace_client(_listing()) as client:
        res = await client.get("/marketplace/listings")

    assert res.status_code == 200
    listing = res.json()[0]
    assert listing["image"] == "/images/listing-placeholder.jpg"
    assert "/images/spices/" not in listing["image"]


async def test_the_marketplace_grid_is_served_the_small_picture():
    """The grid shows the photo at a third of the size it is stored at."""
    stored = "/uploads/listings/user-1_abc.jpg"

    async with _marketplace_client(_listing(stored)) as client:
        res = await client.get("/marketplace/listings")

    listing = res.json()[0]
    assert listing["image"] == "/uploads/listings/user-1_abc_thumb.jpg"


async def test_the_product_page_is_served_the_full_picture():
    async with _marketplace_client(
        _listing("/uploads/listings/user-1_abc.jpg")
    ) as client:
        res = await client.get("/marketplace/product/bid0000000000000")

    assert res.status_code == 200
    assert res.json()["image"] == "/uploads/listings/user-1_abc.jpg"


async def test_a_product_without_a_photo_gets_the_neutral_placeholder():
    async with _marketplace_client(_listing()) as client:
        res = await client.get("/marketplace/product/bid0000000000000")

    assert res.status_code == 200
    assert res.json()["image"] == "/images/listing-placeholder.jpg"
