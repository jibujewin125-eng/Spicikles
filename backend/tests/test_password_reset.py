"""Offline tests for the forgot-password / reset-password flow.

Every outbound email is replaced with a dependency override, so no real reset
link is ever sent. The fake session understands only the statements these two
endpoints emit; concurrency and real row locks are verified separately by the
live-database integration test in ``test_password_reset_live.py``.
"""

import hashlib
import logging
import uuid
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from sqlalchemy import Select, Update

from app.core.auth import hash_password, verify_password
from app.core.database import get_db
from app.core.request_limits import check_request_limit
from app.models import NotificationOutbox, PasswordResetToken, User
from app.routers import auth
from app.services.password_reset_service import (
    build_reset_url,
    generate_reset_token,
    hash_reset_token,
)
from app.services.resend_email_service import get_resend_email_sender


class _Result:
    def __init__(self, scalar=None, rowcount=0):
        self._scalar = scalar
        self.rowcount = rowcount

    def scalar_one_or_none(self):
        return self._scalar


class _User:
    def __init__(self, password="OldPass123!"):
        self.id = uuid.uuid4()
        self.email = "user@example.com"
        self.name = "Test User"
        self.password_hash = hash_password(password)
        self.deleted_at = None
        self.token_version = 0


class _Token:
    def __init__(self, user_id, token_hash, expires_at=None, used_at=None):
        self.id = uuid.uuid4()
        self.user_id = user_id
        self.token_hash = token_hash
        self.expires_at = expires_at or datetime.now(UTC) + timedelta(minutes=20)
        self.used_at = used_at


class _FakeDB:
    def __init__(self, user=None, token=None):
        self.user = user
        self.token = token
        self.expected_hash = token.token_hash if token else None
        self.added = []
        self.commits = 0
        self.consume_guard_forces_failure = False
        self.revoked_sessions = False

    @staticmethod
    def _sql(statement):
        return str(statement.compile(compile_kwargs={"literal_binds": True}))

    async def execute(self, statement, *args, **kwargs):
        if isinstance(statement, Select):
            entity = statement.column_descriptions[0]["entity"]
            if entity is User:
                return _Result(self.user)
            if entity is NotificationOutbox:
                return _Result(None)
            if entity is PasswordResetToken:
                token = self.token
                if token is None or token.used_at is not None:
                    return _Result(None)
                if self.expected_hash and self.expected_hash not in self._sql(statement):
                    return _Result(None)
                if token.expires_at <= datetime.now(UTC):
                    return _Result(None)
                return _Result(token)
        if isinstance(statement, Update):
            table = statement.table.name
            if table == "password_reset_tokens":
                if getattr(statement, "_returning", None):
                    if self.consume_guard_forces_failure:
                        return _Result(None)
                    self.token.used_at = datetime.now(UTC)
                    return _Result(self.token.id)
                return _Result(None, rowcount=1)
            if table == "active_sessions":
                self.revoked_sessions = True
                return _Result(None, rowcount=1)
        raise AssertionError(f"Unexpected statement: {statement}")

    def add(self, obj):
        # SQLAlchemy's AsyncSession.add is synchronous.
        self.added.append(obj)

    async def flush(self):
        return None

    async def commit(self):
        self.commits += 1

    async def rollback(self):
        return None


@pytest.fixture(autouse=True)
def no_redis(monkeypatch):
    import app.core.rate_limiter as rl

    rl._attempts.clear()

    async def _none():
        return None

    monkeypatch.setattr("app.core.request_limits.get_redis", _none)


def _client(db, sender=None):
    sender = sender or (lambda *a, **kw: True)
    app = FastAPI()
    app.include_router(auth.router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_resend_email_sender] = lambda: sender
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app, raise_app_exceptions=True),
        base_url="http://test",
    )


@pytest.mark.asyncio
async def test_forgot_password_stores_only_a_hash_and_emails_the_link():
    db = _FakeDB(user=_User())
    captured = []

    async def sender(email, url):
        captured.append((email, url))
        return True

    async with _client(db, sender) as client:
        res = await client.post(
            "/auth/forgot-password", json={"email": "user@example.com"}
        )

    assert res.status_code == 200
    assert res.json() == {"message": auth.FORGOT_PASSWORD_MESSAGE}
    assert len(db.added) == 1
    row = db.added[0]
    assert isinstance(row, PasswordResetToken)
    assert row.token_hash != ""
    assert len(captured) == 1
    raw_token = captured[0][1].split("#token=", 1)[1]
    assert row.token_hash == hashlib.sha256(raw_token.encode()).hexdigest()
    assert "#token=" in captured[0][1]
    assert raw_token not in res.text
    assert raw_token not in str(row.__dict__)
    assert 0 < (row.expires_at - datetime.now(UTC)).total_seconds() <= 20 * 60
    assert auth.FORGOT_PASSWORD_MESSAGE in res.text


@pytest.mark.asyncio
async def test_unknown_email_gets_the_identical_generic_response(caplog):
    db = _FakeDB(user=None)
    called = []

    async def sender(email, url):
        called.append(url)
        return True

    with caplog.at_level(logging.INFO):
        async with _client(db, sender) as client:
            known = await client.post(
                "/auth/forgot-password", json={"email": "known@example.com"}
            )
            unknown = await client.post(
                "/auth/forgot-password", json={"email": "unknown@example.com"}
            )

    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert db.added == []
    assert called == []
    assert "token=" not in caplog.text


@pytest.mark.asyncio
async def test_email_failure_does_not_change_the_response():
    db = _FakeDB(user=_User())

    async def failing_sender(email, url):
        return False

    async with _client(db, failing_sender) as client:
        res = await client.post(
            "/auth/forgot-password", json={"email": "user@example.com"}
        )
    assert res.status_code == 200
    assert res.json() == {"message": auth.FORGOT_PASSWORD_MESSAGE}
    assert len(db.added) == 1


@pytest.mark.asyncio
async def test_reset_changes_password_consumes_token_and_revokes_sessions():
    user = _User()
    token = generate_reset_token()
    db = _FakeDB(user=user, token=_Token(user.id, hash_reset_token(token)))

    async with _client(db) as client:
        res = await client.post(
            "/auth/reset-password",
            json={
                "token": token,
                "new_password": "FreshPass123!",
                "confirm_password": "FreshPass123!",
            },
        )

    assert res.status_code == 200
    assert verify_password("FreshPass123!", user.password_hash)
    assert not verify_password("OldPass123!", user.password_hash)
    assert user.token_version == 1
    assert db.token.used_at is not None
    assert db.revoked_sessions
    assert db.commits >= 1
    assert "password_hash" not in res.text
    assert token not in res.text
    cookies = res.headers.get_list("set-cookie")
    assert any("access_token=" in c and "Max-Age=0" in c for c in cookies)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("token", "reason"),
    [
        ("", "unknown"),
        ("expired", "expired"),
        ("consumed", "consumed"),
        ("race", "race"),
    ],
)
async def test_reset_rejects_invalid_expired_consumed_and_racing_tokens(token, reason):
    user = _User()
    raw = generate_reset_token()
    if reason == "expired":
        row = _Token(user.id, hash_reset_token(raw), datetime.now(UTC) - timedelta(minutes=1))
    elif reason == "consumed":
        row = _Token(user.id, hash_reset_token(raw), used_at=datetime.now(UTC))
    else:
        row = _Token(user.id, hash_reset_token(raw))
    db = _FakeDB(user=user, token=row if reason != "unknown" else None)
    if reason == "race":
        db.consume_guard_forces_failure = True
    presented = "x" * 43 if reason == "unknown" else raw

    async with _client(db) as client:
        res = await client.post(
            "/auth/reset-password",
            json={
                "token": presented,
                "new_password": "FreshPass123!",
                "confirm_password": "FreshPass123!",
            },
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_OR_EXPIRED_TOKEN"
    assert verify_password("OldPass123!", user.password_hash)
    assert user.token_version == 0


@pytest.mark.asyncio
async def test_password_mismatch_is_rejected_before_token_lookup():
    user = _User()
    raw = generate_reset_token()
    db = _FakeDB(user=user, token=_Token(user.id, hash_reset_token(raw)))

    async with _client(db) as client:
        res = await client.post(
            "/auth/reset-password",
            json={
                "token": raw,
                "new_password": "FreshPass123!",
                "confirm_password": "Different123!",
            },
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "PASSWORD_MISMATCH"
    assert verify_password("OldPass123!", user.password_hash)
    assert db.commits == 0


@pytest.mark.asyncio
async def test_password_equal_to_current_is_rejected():
    user = _User()
    raw = generate_reset_token()
    db = _FakeDB(user=user, token=_Token(user.id, hash_reset_token(raw)))

    async with _client(db) as client:
        res = await client.post(
            "/auth/reset-password",
            json={
                "token": raw,
                "new_password": "OldPass123!",
                "confirm_password": "OldPass123!",
            },
        )

    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "PASSWORD_UNCHANGED"
    assert db.token.used_at is None


def test_reset_url_uses_a_fragment_and_trusted_origin(monkeypatch):
    monkeypatch.setattr("app.services.password_reset_service.settings.frontend_base_url", "https://app.example.com/")
    token = generate_reset_token()
    url = build_reset_url(token)
    assert url == f"https://app.example.com/en/reset-password#token={token}"
    assert "?" not in url


def test_token_generation_is_random_and_hashed(monkeypatch):
    a, b = generate_reset_token(), generate_reset_token()
    assert a != b
    assert len(a) >= 43
    assert hash_reset_token(a) == hashlib.sha256(a.encode()).hexdigest()
    assert a not in hash_reset_token(a)


def test_long_password_is_hashed_and_verified_without_error():
    long_password = "A" * 100 + "\U00010348"
    digest = hash_password(long_password)
    assert verify_password(long_password, digest)
    assert not verify_password(long_password + "x", digest)


@pytest.mark.asyncio
async def test_reset_accepts_a_long_password():
    user = _User()
    raw = generate_reset_token()
    db = _FakeDB(user=user, token=_Token(user.id, hash_reset_token(raw)))
    long_password = "B" * 120

    async with _client(db) as client:
        res = await client.post(
            "/auth/reset-password",
            json={
                "token": raw,
                "new_password": long_password,
                "confirm_password": long_password,
            },
        )

    assert res.status_code == 200
    assert verify_password(long_password, user.password_hash)


@pytest.mark.asyncio
@pytest.mark.parametrize("bad_url", ["not-a-url", "http://["])
async def test_misconfigured_reset_url_never_reveals_account_existence(bad_url):
    user = _User()
    db = _FakeDB(user=user)
    called = []

    async def sender(email, url):
        called.append(url)
        return True

    import app.services.password_reset_service as prs

    original = prs.settings.frontend_base_url
    prs.settings.frontend_base_url = bad_url
    try:
        async with _client(db, sender) as client:
            known = await client.post(
                "/auth/forgot-password", json={"email": "user@example.com"}
            )
            unknown_client = _client(_FakeDB(user=None), sender)
            async with unknown_client as unknown_c:
                unknown = await unknown_c.post(
                    "/auth/forgot-password", json={"email": "nobody@example.com"}
                )
    finally:
        prs.settings.frontend_base_url = original

    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert called == []


@pytest.mark.asyncio
async def test_rate_limit_uses_redis_when_available(monkeypatch):
    class _Redis:
        def __init__(self):
            self.count = 0

        async def incr(self, key):
            self.count += 1
            return self.count

        async def expire(self, key, seconds):
            return True

        async def ttl(self, key):
            return 900

    redis = _Redis()

    async def _redis():
        return redis

    monkeypatch.setattr("app.core.request_limits.get_redis", _redis)
    for _ in range(3):
        await check_request_limit("test-account", max_attempts=3, window_seconds=900)
    with pytest.raises(HTTPException) as exc:
        await check_request_limit("test-account", max_attempts=3, window_seconds=900)
    assert exc.value.status_code == 429
    assert exc.value.headers["Retry-After"] == "900"
