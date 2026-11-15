"""Image upload: the storage tiers and their failure modes.

The defect these guard against is one this deployment lived with for a
year: an httpx transport error while talking to Supabase Storage
escaped the upload route and surfaced as a bare HTTP 500, so a wrong
SUPABASE_URL looked like an application bug and image uploads never
worked at all.

Everything here runs offline: no database, no network. The route's
authentication dependency is overridden, and the storage provider is
faked.
"""

import os
import uuid

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from PIL import Image

from app.core import deps
from app.routers import upload as upload_module
from app.services import image_storage
from app.services.image_storage import (
    STORAGE_LOCAL,
    STORAGE_SUPABASE,
    delete_locally,
    path_from_url,
    store,
    store_locally,
)

PNG_BYTES = None


def _png() -> bytes:
    global PNG_BYTES
    if PNG_BYTES is None:
        import io

        buf = io.BytesIO()
        Image.new("RGB", (64, 64), (30, 90, 160)).save(buf, format="PNG")
        PNG_BYTES = buf.getvalue()
    return PNG_BYTES


class _FakeUser:
    def __init__(self):
        self.id = uuid.uuid4()


class _FakeResponse:
    def __init__(self, status_code: int, text: str = ""):
        self.status_code = status_code
        self.text = text


class _FailingClient:
    """An httpx client whose PUT fails the way a wrong host does."""

    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc_info):
        return False

    async def put(self, *args, **kwargs):
        raise httpx.ConnectError("Name or service not known")

    async def delete(self, *args, **kwargs):
        raise httpx.ConnectError("Name or service not known")

    async def get(self, *args, **kwargs):
        raise httpx.ConnectError("Name or service not known")


class _WorkingClient:
    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc_info):
        return False

    async def put(self, *args, **kwargs):
        return _FakeResponse(200, '{"Key":"avatars/x.jpg"}')

    async def delete(self, *args, **kwargs):
        return _FakeResponse(200)

    async def get(self, *args, **kwargs):
        return _FakeResponse(200, "[]")


@pytest.fixture
def broken_supabase(monkeypatch):
    """Configured, but the host does not resolve - the production case."""
    monkeypatch.setattr(
        image_storage.settings, "supabase_url", "https://no-such-project.supabase.co"
    )
    monkeypatch.setattr(image_storage.settings, "supabase_service_key", "secret-key")
    monkeypatch.setattr(httpx, "AsyncClient", _FailingClient)


# ---------------------------------------------------------------------------
# The storage tiers
# ---------------------------------------------------------------------------


async def test_an_unreachable_supabase_falls_back_to_the_instance_disk(
    upload_dir, broken_supabase
):
    url, storage = await store("avatars", "avatars/x.jpg", _png(), "image/png")

    assert storage == STORAGE_LOCAL
    assert url == "/uploads/avatars/x.jpg"
    assert (upload_dir / "avatars" / "x.jpg").exists()


async def test_an_unconfigured_supabase_falls_back_to_the_instance_disk(
    upload_dir, no_supabase
):
    url, storage = await store("avatars", "avatars/x.jpg", _png(), "image/png")

    assert storage == STORAGE_LOCAL
    assert url == "/uploads/avatars/x.jpg"
    assert (upload_dir / "avatars" / "x.jpg").exists()


async def test_a_reachable_supabase_is_used(upload_dir, monkeypatch):
    monkeypatch.setattr(
        image_storage.settings, "supabase_url", "https://project.supabase.co"
    )
    monkeypatch.setattr(image_storage.settings, "supabase_service_key", "secret-key")
    monkeypatch.setattr(httpx, "AsyncClient", _WorkingClient)

    url, storage = await store("avatars", "avatars/x.jpg", _png(), "image/png")

    assert storage == STORAGE_SUPABASE
    assert url == (
        "https://project.supabase.co/storage/v1/object/public/avatars/avatars/x.jpg"
    )
    # Nothing was written to the disk.
    assert not (upload_dir / "avatars" / "x.jpg").exists()


async def test_a_supabase_refusal_falls_back_too(upload_dir, monkeypatch):
    """A storage provider that says no must not end the upload."""

    class _RefusingClient(_WorkingClient):
        async def put(self, *args, **kwargs):
            return _FakeResponse(401, "invalid key")

    monkeypatch.setattr(
        image_storage.settings, "supabase_url", "https://project.supabase.co"
    )
    monkeypatch.setattr(image_storage.settings, "supabase_service_key", "wrong")
    monkeypatch.setattr(httpx, "AsyncClient", _RefusingClient)

    url, storage = await store("avatars", "avatars/x.jpg", _png(), "image/png")

    assert storage == STORAGE_LOCAL
    assert (upload_dir / "avatars" / "x.jpg").exists()


async def test_neither_store_available_is_a_readable_error(upload_dir, monkeypatch):
    """A disk that cannot be written answers with a message, not a 500."""
    monkeypatch.setattr(image_storage.settings, "supabase_url", "")
    monkeypatch.setattr(image_storage.settings, "supabase_service_key", "")

    def _boom(*args, **kwargs):
        raise OSError("Read-only file system")

    monkeypatch.setattr(image_storage.os, "makedirs", _boom)

    with pytest.raises(HTTPException) as excinfo:
        await store("avatars", "avatars/x.jpg", _png(), "image/png")

    assert excinfo.value.status_code == 502
    assert excinfo.value.detail["code"] == "STORAGE_UNAVAILABLE"


# ---------------------------------------------------------------------------
# Deleting
# ---------------------------------------------------------------------------


def test_a_local_object_can_be_removed(upload_dir):
    store_locally("avatars", "avatars/x.jpg", _png())
    assert (upload_dir / "avatars" / "x.jpg").exists()

    assert delete_locally("avatars/x.jpg") is True
    assert not (upload_dir / "avatars" / "x.jpg").exists()


def test_removing_an_object_that_is_not_there_is_not_an_error(upload_dir):
    assert delete_locally("avatars/nothing.jpg") is False


def test_a_path_is_recovered_from_either_url_shape():
    # A Supabase public URL.
    assert (
        path_from_url(
            "https://project.supabase.co/storage/v1/object/public/avatars/"
            "avatars/user_abc.jpg",
            "avatars",
        )
        == "avatars/user_abc.jpg"
    )
    # A local one.
    assert (
        path_from_url("/uploads/avatars/user_abc.jpg", "avatars")
        == "avatars/user_abc.jpg"
    )
    # Something else entirely.
    assert path_from_url("https://example.test/photo.jpg", "avatars") is None


# ---------------------------------------------------------------------------
# The route
# ---------------------------------------------------------------------------


@pytest.fixture
def upload_client(monkeypatch, upload_dir):
    """The upload route with its authentication dependency replaced."""
    app = FastAPI()
    app.include_router(upload_module.router)
    # One account for the whole test: the route binds an object to the
    # owner's id, so a second, different identity could not delete it.
    account = _FakeUser()
    app.dependency_overrides[deps.get_current_user] = lambda: account
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


async def test_the_route_returns_a_local_url_when_supabase_is_unreachable(
    upload_client, broken_supabase
):
    async with upload_client as client:
        res = await client.post(
            "/upload/image",
            files={"file": ("a.png", _png(), "image/png")},
            data={"bucket": "avatars"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["storage"] == STORAGE_LOCAL
    assert body["url"].startswith("/uploads/avatars/")
    assert body["path"].startswith("avatars/")


async def test_the_route_rejects_a_type_it_does_not_accept(upload_client, no_supabase):
    async with upload_client as client:
        res = await client.post(
            "/upload/image",
            files={"file": ("a.txt", b"not an image", "text/plain")},
            data={"bucket": "avatars"},
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_TYPE"


async def test_the_route_rejects_a_file_that_is_not_an_image(
    upload_client, no_supabase
):
    """A file that claims to be a PNG but is not one is a 400, not a 500."""
    async with upload_client as client:
        res = await client.post(
            "/upload/image",
            files={"file": ("a.png", b"not really a png", "image/png")},
            data={"bucket": "avatars"},
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_IMAGE"


async def test_the_route_deletes_a_local_object(upload_client, no_supabase):
    async with upload_client as client:
        res = await client.post(
            "/upload/image",
            files={"file": ("a.png", _png(), "image/png")},
            data={"bucket": "avatars"},
        )
        stored = res.json()

        res = await client.delete(
            "/upload/image",
            params={"url": stored["url"], "bucket": "avatars"},
        )

    assert res.status_code == 200
    assert not os.path.exists(
        os.path.join(image_storage.settings.upload_dir, stored["path"])
    )


async def test_the_route_refuses_to_delete_someone_elses_image(
    upload_client, no_supabase
):
    async with upload_client as client:
        res = await client.delete(
            "/upload/image",
            params={"path": "avatars/someone-else_x.jpg", "bucket": "avatars"},
        )

    assert res.status_code == 404
