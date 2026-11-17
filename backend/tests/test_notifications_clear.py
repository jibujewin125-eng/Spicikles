"""Deleting notifications.

The single delete and the "clear all" both belong to the signed-in
account: a trader collects notifications from the farmers who bid on
their listings and from the platform, and neither could be removed.
"""

import uuid

import httpx
import pytest
from fastapi import FastAPI

from app.core import deps
from app.core.database import get_db
from app.models import Notification
from app.routers import notifications as notifications_module


class _FakeUser:
    def __init__(self):
        self.id = uuid.uuid4()
        self.email = "trader@test.com"
        self.role = "trader"


class _FakeResult:
    def __init__(self, value=None, rowcount=0):
        self._value = value
        self.rowcount = rowcount

    def scalar_one_or_none(self):
        return self._value

    def scalars(self):
        return list(self._value or [])

    def first(self):
        return self._value


class _FakeDB:
    def __init__(self, notification=None):
        self.notification = notification
        self.executed = []
        self.committed = False

    async def execute(self, statement):
        self.executed.append(statement)
        if self.notification is not None:
            return _FakeResult(self.notification)
        return _FakeResult(rowcount=3)

    async def delete(self, obj):
        self.deleted = obj

    async def commit(self):
        self.committed = True


@pytest.fixture
def notifications_client():
    user = _FakeUser()
    db = _FakeDB()

    app = FastAPI()
    app.include_router(notifications_module.router)
    app.dependency_overrides[deps.get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    client = httpx.AsyncClient(transport=transport, base_url="http://test")
    client.db = db
    client.user = user
    return client


async def test_clearing_every_notification_answers_with_how_many_went(
    notifications_client,
):
    async with notifications_client as client:
        res = await client.delete("/notifications")

    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "cleared"
    assert body["deleted"] == 3


async def test_clearing_only_touches_this_accounts_notifications(
    notifications_client,
):
    """Another account's notifications are not in scope."""
    async with notifications_client as client:
        await client.delete("/notifications")

    statement = notifications_client.db.executed[0]
    assert isinstance(statement, __import__("sqlalchemy").sql.Delete)
    # The predicate names the signed-in account, so nothing else can match.
    compiled = str(statement.compile(compile_kwargs={"literal_binds": True}))
    assert str(notifications_client.user.id).replace("-", "") in compiled
    assert "notifications.user_id" in compiled


async def test_clearing_commits_the_deletion(notifications_client):
    async with notifications_client as client:
        await client.delete("/notifications")

    assert notifications_client.db.committed is True


async def test_the_single_delete_still_works(notifications_client):
    """The per-notification delete is the one that was always wired up."""
    notification = Notification(id=uuid.uuid4(), user_id=notifications_client.user.id)
    notifications_client.db.notification = notification

    async with notifications_client as client:
        res = await client.delete(f"/notifications/{notification.id}")

    assert res.status_code == 200
    assert res.json()["status"] == "deleted"
