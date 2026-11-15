"""The profile response and the avatar it carries.

The profile screen reads ``GET /users/profile`` to show the photo the
account already has. That response never included the avatar, so the
screen always fell back to the placeholder - a photo that had been
uploaded and saved looked as though it had never been taken.

The PATCH also has to tell "the avatar was not mentioned" apart from
"the avatar is explicitly null": without that distinction a photo could
be uploaded and stored but never removed.
"""

import uuid
from datetime import UTC, datetime
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from app.core import deps
from app.routers import users


class _FakeSession:
    async def commit(self):
        return None

    async def refresh(self, obj):
        return None


def _account(**overrides):
    account = SimpleNamespace(
        id=uuid.uuid4(),
        name="A Farmer",
        email="a@test.com",
        role="farmer",
        avatar_url=None,
        created_at=datetime(2026, 1, 1, tzinfo=UTC),
    )
    for key, value in overrides.items():
        setattr(account, key, value)
    return account


@pytest.fixture
def profile_client():
    app = FastAPI()
    app.include_router(users.router)
    account = _account()
    app.dependency_overrides[deps.get_current_user] = lambda: account
    app.dependency_overrides[users.get_db] = lambda: _FakeSession()
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    return httpx.AsyncClient(transport=transport, base_url="http://test"), account


async def test_the_profile_carries_the_avatar(profile_client):
    client, _ = profile_client
    async with client:
        res = await client.get("/users/profile")

    assert res.status_code == 200
    body = res.json()
    assert "avatar_url" in body
    assert body["avatar_url"] is None


async def test_the_profile_carries_a_saved_avatar():
    app = FastAPI()
    app.include_router(users.router)
    app.dependency_overrides[deps.get_current_user] = lambda: _account(
        avatar_url="/uploads/avatars/user_x.jpg"
    )
    app.dependency_overrides[users.get_db] = lambda: _FakeSession()
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/users/profile")

    assert res.json()["avatar_url"] == "/uploads/avatars/user_x.jpg"


async def test_an_explicit_null_clears_the_avatar():
    app = FastAPI()
    app.include_router(users.router)
    account = _account(avatar_url="/uploads/avatars/user_x.jpg")
    app.dependency_overrides[deps.get_current_user] = lambda: account
    app.dependency_overrides[users.get_db] = lambda: _FakeSession()
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.patch("/users/profile", json={"avatar_url": None})

    assert res.status_code == 200
    assert account.avatar_url is None


async def test_a_patch_that_mentions_nothing_leaves_the_avatar_alone():
    app = FastAPI()
    app.include_router(users.router)
    account = _account(avatar_url="/uploads/avatars/user_x.jpg")
    app.dependency_overrides[deps.get_current_user] = lambda: account
    app.dependency_overrides[users.get_db] = lambda: _FakeSession()
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.patch("/users/profile", json={"name": "A New Name"})

    assert res.status_code == 200
    assert account.avatar_url == "/uploads/avatars/user_x.jpg"
