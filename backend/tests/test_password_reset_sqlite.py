"""Database-backed integration test for password reset.

Uses an in-memory SQLite database with only the three tables the flow needs.
This exercises real SQL (including UPDATE ... RETURNING), real commits and
replay protection. It does not emulate PostgreSQL row locks; the guarded live
PostgreSQL suite remains the place for multi-connection lock contention.
"""

import uuid
from datetime import UTC, datetime, timedelta

import httpx
import pytest

pytest.importorskip("aiosqlite")

from fastapi import FastAPI  # noqa: E402
from sqlalchemy import select  # noqa: E402
from sqlalchemy.dialects.postgresql import JSONB  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine  # noqa: E402
from sqlalchemy.ext.compiler import compiles  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.core.auth import hash_password, verify_password  # noqa: E402
from app.core.database import Base, get_db  # noqa: E402
from app.models import ActiveSession, NotificationOutbox, PasswordResetToken, User  # noqa: E402
from app.routers import auth  # noqa: E402
from app.services.password_reset_service import hash_reset_token  # noqa: E402
from app.services.resend_email_service import get_resend_email_sender  # noqa: E402


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    return "JSON"


@pytest.fixture(autouse=True)
def no_redis(monkeypatch):
    import app.core.rate_limiter as rl

    rl._attempts.clear()

    async def _none():
        return None

    monkeypatch.setattr("app.core.request_limits.get_redis", _none)


@pytest.fixture
async def database():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    tables = [
        User.__table__,
        PasswordResetToken.__table__,
        ActiveSession.__table__,
        NotificationOutbox.__table__,
    ]
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda sync_conn: Base.metadata.create_all(sync_conn, tables=tables)
        )
    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    async def override_db():
        async with session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    yield session_factory, override_db
    await engine.dispose()


@pytest.mark.asyncio
async def test_full_flow_against_a_real_database(database):
    session_factory, override_db = database
    captured = []

    async def sender(email, url):
        captured.append(url)
        return True

    async with session_factory() as session:
        user = User(
            id=uuid.uuid4(),
            email="farmer@example.com",
            password_hash=hash_password("OldPass123!"),
            role="farmer",
        )
        session.add(user)
        await session.flush()
        session.add(
            ActiveSession(
                user_id=user.id,
                jti=uuid.uuid4().hex,
                refresh_token_hash="x" * 64,
                expires_at=datetime.now(UTC) + timedelta(days=7),
            )
        )
        await session.commit()
        user_id = user.id

    app = FastAPI()
    app.include_router(auth.router)
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_resend_email_sender] = lambda: sender
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app, raise_app_exceptions=True),
        base_url="http://test",
    )

    async with client:
        unknown = await client.post(
            "/auth/forgot-password", json={"email": "nobody@example.com"}
        )
        known = await client.post(
            "/auth/forgot-password", json={"email": "FARMER@example.com"}
        )
        assert unknown.status_code == known.status_code == 200
        assert unknown.json() == known.json()
        assert len(captured) == 1

        raw_token = captured[0].split("#token=", 1)[1]
        async with session_factory() as session:
            rows = (await session.execute(select(PasswordResetToken))).scalars().all()
            assert len(rows) == 1
            assert rows[0].token_hash == hash_reset_token(raw_token)
            assert raw_token not in rows[0].token_hash
            assert rows[0].used_at is None

        # A second outstanding token must be invalidated when one is consumed.
        async with session_factory() as session:
            second_raw = "s" * 43
            session.add(
                PasswordResetToken(
                    user_id=user_id,
                    token_hash=hash_reset_token(second_raw),
                    expires_at=datetime.now(UTC) + timedelta(minutes=20),
                )
            )
            await session.commit()

        first = await client.post(
            "/auth/reset-password",
            json={
                "token": raw_token,
                "new_password": "FreshPass123!",
                "confirm_password": "FreshPass123!",
            },
        )
        assert first.status_code == 200
        replay = await client.post(
            "/auth/reset-password",
            json={
                "token": raw_token,
                "new_password": "AnotherPass123!",
                "confirm_password": "AnotherPass123!",
            },
        )
        assert replay.status_code == 400
        assert replay.json()["detail"]["code"] == "INVALID_OR_EXPIRED_TOKEN"
        invalid_other = await client.post(
            "/auth/reset-password",
            json={
                "token": second_raw,
                "new_password": "AnotherPass123!",
                "confirm_password": "AnotherPass123!",
            },
        )
        assert invalid_other.status_code == 400

        async with session_factory() as session:
            user_row = (
                await session.execute(select(User).where(User.id == user_id))
            ).scalar_one()
            assert verify_password("FreshPass123!", user_row.password_hash)
            assert not verify_password("OldPass123!", user_row.password_hash)
            assert user_row.token_version == 1
            tokens = (await session.execute(select(PasswordResetToken))).scalars().all()
            assert len(tokens) == 2
            assert all(t.used_at is not None for t in tokens)
            sessions = (await session.execute(select(ActiveSession))).scalars().all()
            assert sessions and all(s.revoked for s in sessions)
