"""The trader's listing photo.

The endpoint used to write the raw upload to the instance disk and
nothing else: no re-encoding, no durable store, no deletion of the
photo it replaced, and a 500 when any of that went wrong. These tests
pin down what it does now, offline - no database and no network.
"""

import io
import uuid
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI
from PIL import Image

from app.core import deps
from app.core.database import get_db
from app.models import Trader, TraderBid
from app.routers import traders as traders_module
from app.services import image_storage


def _jpeg(width: int = 200, height: int = 150) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), (180, 120, 60)).save(buf, format="JPEG")
    return buf.getvalue()


class _FakeUser:
    def __init__(self):
        self.id = uuid.uuid4()
        self.role = "trader"


class _FakeTrader:
    def __init__(self, user_id: uuid.UUID):
        self.id = uuid.uuid4()
        self.user_id = user_id
        self.store_name = "Test Spice House"


class _FakeBid:
    def __init__(self, trader_id: uuid.UUID):
        self.id = uuid.uuid4()
        # A public reference: 16 characters from the digits-and-lowercase
        # alphabet the application issues.
        self.public_id = "bid0000000000000"
        self.trader_id = trader_id
        self.commodity = "nutmeg"
        self.bid_price_per_kg = 615.0
        self.image_url = None
        self.active_until = datetime.now(UTC)
        self.created_at = datetime.now(UTC)


class _FakeResult:
    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value


class _FakeDB:
    """Just enough session for the endpoint's three lookups."""

    def __init__(self, bid, trader):
        self.bid = bid
        self.trader = trader
        self.committed = False

    async def execute(self, statement):
        entity = statement.column_descriptions[0]["entity"]
        if entity is TraderBid:
            return _FakeResult(self.bid)
        if entity is Trader:
            return _FakeResult(self.trader)
        return _FakeResult(None)

    async def commit(self):
        self.committed = True

    async def refresh(self, obj):
        return None


@pytest.fixture
def bid_client(no_supabase, upload_dir):
    """The traders router with its session and its database replaced."""
    user = _FakeUser()
    trader = _FakeTrader(user.id)
    bid = _FakeBid(trader.id)
    db = _FakeDB(bid, trader)

    app = FastAPI()
    app.include_router(traders_module.router)
    app.dependency_overrides[deps.get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    client = httpx.AsyncClient(transport=transport, base_url="http://test")
    client.bid = bid
    client.db = db
    return client


async def test_the_photo_is_stored_and_the_bid_keeps_it(bid_client, upload_dir):
    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.jpg", _jpeg(), "image/jpeg")},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["image_url"].startswith("/uploads/listings/")
    assert body["image_url"].endswith(".jpg")
    assert client.bid.image_url == body["image_url"]

    # The file is really there, on the tier the response names.
    assert body["storage"] == image_storage.STORAGE_LOCAL
    stored = upload_dir / "listings" / body["image_url"].rsplit("/", 1)[1]
    assert stored.exists()

    with Image.open(stored) as img:
        assert img.format == "JPEG"


async def test_the_photo_is_re_encoded_not_stored_as_it_arrived(bid_client, upload_dir):
    """The upload is bounded and re-encoded before it is stored."""
    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.png", _png(), "image/png")},
        )

    assert res.status_code == 200
    body = res.json()
    stored = upload_dir / "listings" / body["image_url"].rsplit("/", 1)[1]

    with Image.open(stored) as img:
        assert img.format == "JPEG"
        assert max(img.size) <= image_storage.LISTING_MAX_DIMENSION


async def test_a_card_sized_companion_is_written_beside_the_photo(
    bid_client, upload_dir
):
    """The marketplace grid asks for the small copy, so it has to exist."""
    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.jpg", _jpeg(), "image/jpeg")},
        )

    body = res.json()
    card = image_storage.thumbnail_path_for(
        body["image_url"].replace("/uploads/", "", 1)
    )
    assert (upload_dir / card).exists()


async def test_replacing_a_photo_removes_the_one_it_replaced(bid_client, upload_dir):
    """Every replacement used to orphan the previous file."""
    async with bid_client as client:
        first = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.jpg", _jpeg(), "image/jpeg")},
        )
        first_url = first.json()["image_url"]
        first_file = upload_dir / "listings" / first_url.rsplit("/", 1)[1]
        first_card = upload_dir / image_storage.thumbnail_path_for(
            first_url.replace("/uploads/", "", 1)
        )
        assert first_file.exists()

        second = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("b.jpg", _jpeg(300, 300), "image/jpeg")},
        )

    assert second.status_code == 200
    assert second.json()["image_url"] != first_url
    assert not first_file.exists()
    assert not first_card.exists()


async def test_a_photo_that_is_not_an_image_is_a_readable_failure(bid_client):
    """A corrupt file answers with a message, not a 500."""
    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.png", b"not really a png", "image/png")},
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_IMAGE"


async def test_a_type_that_is_not_an_image_is_refused(bid_client):
    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.txt", b"plain text", "text/plain")},
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_FILE_TYPE"


async def test_a_file_over_the_limit_is_refused(bid_client):
    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.jpg", b"x" * (5 * 1024 * 1024 + 1), "image/jpeg")},
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "FILE_TOO_LARGE"


async def test_someone_elses_bid_is_refused(bid_client):
    """The photo belongs to the bid, so only its trader may attach one."""
    other = _FakeTrader(uuid.uuid4())
    bid_client.db.trader = other

    async with bid_client as client:
        res = await client.post(
            f"/traders/bids/{client.bid.public_id}/upload",
            files={"file": ("a.jpg", _jpeg(), "image/jpeg")},
        )

    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "NOT_OWNER"


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (30, 90, 160)).save(buf, format="PNG")
    return buf.getvalue()
