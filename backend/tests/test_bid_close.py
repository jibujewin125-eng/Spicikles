"""The trader's close-the-deal endpoint.

A bid used to have two states: live, and expired. There was no way to
say a deal had actually been made, so "this bid is over" and "this bid
traded" were the same thing. These tests pin down what closing does:
the farmer's expression becomes completed, the bid leaves the
marketplace, and the bid cannot be re-activated.

Everything runs offline - no database, no network - with the session
replaced by a fake one.
"""

import uuid
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI

from app.core import deps
from app.core.database import get_db
from app.models import BidExpression, Trader, TraderBid
from app.routers import traders as traders_module


class _FakeUser:
    def __init__(self):
        self.id = uuid.uuid4()
        self.role = "trader"
        self.name = "A Trader"
        self.email = "trader@test.com"


class _FakeTrader:
    def __init__(self, user_id: uuid.UUID):
        self.id = uuid.uuid4()
        self.user_id = user_id
        self.verified = True
        self.store_name = "Test Spice House"


class _FakeBid:
    def __init__(self, trader_id: uuid.UUID):
        self.id = uuid.uuid4()
        self.public_id = "bid0000000000000"
        self.trader_id = trader_id
        self.commodity = "nutmeg"
        self.bid_price_per_kg = 615.0
        self.image_url = None
        self.active_until = datetime.now(UTC) + __import__("datetime").timedelta(days=7)
        self.created_at = datetime.now(UTC)
        self.closed_at = None
        self.closed_expression_id = None


class _FakeExpression:
    def __init__(self, bid_id: uuid.UUID, farmer_id: uuid.UUID):
        self.id = uuid.uuid4()
        self.farmer_id = farmer_id
        self.trader_bid_id = bid_id
        self.yield_qty_kg = 100
        self.status = "pending"
        self.created_at = datetime.now(UTC)


class _FakeResult:
    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value

    def scalars(self):
        return list(self._value or [])

    def first(self):
        return self._value


class _FakeDB:
    """Just enough session for the endpoint's lookups."""

    def __init__(self, bid, trader, expression, other_expression=None):
        self.bid = bid
        self.trader = trader
        self.expression = expression
        self.other_expression = other_expression
        self.committed = False

    async def execute(self, statement):
        entity = statement.column_descriptions[0]["entity"]
        if entity is TraderBid:
            return _FakeResult(self.bid)
        if entity is Trader:
            return _FakeResult(self.trader)
        if entity is BidExpression:
            return _FakeResult(self.expression)
        return _FakeResult(None)

    async def add(self, obj):
        return None

    async def commit(self):
        self.committed = True

    async def rollback(self):
        # The best-effort helpers roll back if a notification or audit
        # write fails; a fake session needs the same surface.
        return None

    async def refresh(self, obj):
        return None

    async def delete(self, obj):
        return None


@pytest.fixture
def close_client():
    """The traders router with its session and its database replaced."""
    user = _FakeUser()
    trader = _FakeTrader(user.id)
    bid = _FakeBid(trader.id)
    expression = _FakeExpression(bid.id, uuid.uuid4())
    db = _FakeDB(bid, trader, expression)

    app = FastAPI()
    app.include_router(traders_module.router)
    app.dependency_overrides[deps.get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    client = httpx.AsyncClient(transport=transport, base_url="http://test")
    client.bid = bid
    client.db = db
    client.expression = expression
    client.user = user
    return client


async def test_closing_a_deal_completes_the_expression_and_closes_the_bid(
    close_client,
):
    async with close_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )

    assert res.status_code == 200
    assert client.expression.status == "transacted"
    assert client.bid.closed_at is not None
    assert str(client.bid.closed_expression_id) == str(client.expression.id)


async def test_the_bid_the_deal_was_closed_against_is_named(close_client):
    async with close_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )

    body = res.json()
    assert body["closed_at"] is not None
    assert body["closed_expression_id"] == str(client.expression.id)


async def test_an_expression_from_another_bid_is_refused(close_client):
    """The deal belongs to a bid; an expression from elsewhere cannot close it."""
    other = _FakeExpression(uuid.uuid4(), uuid.uuid4())
    close_client.db.expression = other

    async with close_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(other.id)},
        )

    assert res.status_code == 404
    assert res.json()["detail"]["code"] == "EXPRESSION_NOT_FOUND"
    assert close_client.bid.closed_at is None


async def test_someone_elses_bid_cannot_be_closed(close_client):
    close_client.db.trader = _FakeTrader(uuid.uuid4())

    async with close_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )

    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "NOT_OWNER"


async def test_a_declined_expression_cannot_be_closed(close_client):
    """A moderation-terminal outcome is final."""
    close_client.expression.status = "declined"

    async with close_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )

    assert res.status_code == 409
    assert res.json()["detail"]["code"] == "EXPRESSION_TERMINAL"


async def test_closing_the_same_deal_twice_is_one_deal(close_client):
    async with close_client as client:
        first = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )
        second = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )

    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["closed_at"] == first.json()["closed_at"]


async def test_a_bid_cannot_be_closed_with_a_second_farmer(close_client):
    """Two farmers cannot both have this deal."""
    async with close_client as client:
        await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(client.expression.id)},
        )
        another = _FakeExpression(client.bid.id, uuid.uuid4())
        close_client.db.expression = another
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": str(another.id)},
        )

    assert res.status_code == 409
    assert res.json()["detail"]["code"] == "BID_ALREADY_CLOSED"


async def test_a_malformed_expression_id_is_refused(close_client):
    async with close_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/close",
            json={"expression_id": "not-a-uuid"},
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_ID"
