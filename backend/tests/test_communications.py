"""Tests for the centralized email and notification infrastructure.

Provider calls are mocked. No real email or push notification is sent, and no
credentials are used. An in-memory SQLite database exercises real SQL commits.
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

from app.core.auth import hash_password  # noqa: E402
from app.core.database import Base, get_db  # noqa: E402
from app.core.deps import get_current_user  # noqa: E402
from app.models import (  # noqa: E402
    AdminAlert,
    EmailEvent,
    EmailLog,
    EmailPreference,
    IssueReport,
    NotificationLog,
    NotificationOutbox,
    NotificationPreference,
    PushSubscription,
    User,
)
from app.routers import email as email_router  # noqa: E402
from app.routers import email_webhooks, push  # noqa: E402
from app.services.email import email_service  # noqa: E402
from app.services.email.email_events import process_webhook_event  # noqa: E402
from app.services.email.email_queue import enqueue, process_outbox  # noqa: E402


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    # Tests use SQLite but production uses PostgreSQL JSONB.
    return "JSON"


class FakeResendClient:
    def __init__(self, fail=False):
        self.fail = fail
        self.calls = []

    @property
    def available(self):
        return True

    async def send_async(
        self,
        *,
        from_email,
        to,
        subject,
        html,
        text=None,
        reply_to=None,
        tags=None,
        idempotency_key=None,
    ):
        self.calls.append(
            {
                "params": {
                    "from": from_email,
                    "to": to,
                    "subject": subject,
                    "html": html,
                    "text": text,
                    "tags": tags,
                },
                "options": {"idempotency_key": idempotency_key} if idempotency_key else None,
            }
        )
        if self.fail:
            raise RuntimeError("provider down https://secret.example/path")
        return {"id": "resend_test_123"}


@pytest.fixture
async def database():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    tables = [
        User.__table__,
        EmailLog.__table__,
        EmailEvent.__table__,
        EmailPreference.__table__,
        PushSubscription.__table__,
        NotificationOutbox.__table__,
        NotificationLog.__table__,
        NotificationPreference.__table__,
        AdminAlert.__table__,
        IssueReport.__table__,
    ]
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda sync_conn: Base.metadata.create_all(sync_conn, tables=tables)
        )
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_db():
        async with factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    yield factory, override_db
    await engine.dispose()


async def _user(factory, email="farmer@example.com"):
    async with factory() as db:
        user = User(
            id=uuid.uuid4(),
            email=email,
            password_hash=hash_password("Pass123!"),
            role="farmer",
            name="Test Farmer",
        )
        db.add(user)
        await db.commit()
        return user.id


@pytest.mark.asyncio
async def test_send_email_logs_acceptance_without_leaking_content(monkeypatch, database):
    factory, db_override = database
    await _user(factory)
    fake = FakeResendClient()
    monkeypatch.setattr(email_service, "get_resend_client", lambda: fake)

    async with factory() as db:
        ok = await email_service.send_email(
            db,
            recipient="farmer@example.com",
            subject="Welcome",
            template_name="welcome",
            context={"user_name": "Test", "role": "farmer"},
            email_type="welcome",
        )
        await db.commit()
        log = (await db.execute(select(EmailLog))).scalar_one()

    assert ok is True
    assert log.status == "sent"
    assert log.resend_email_id == "resend_test_123"
    assert len(fake.calls) == 1
    assert fake.calls[0]["params"]["to"] == ["farmer@example.com"]
    assert fake.calls[0]["params"]["tags"] == {"category": "welcome"}
    assert fake.calls[0]["options"] is None


@pytest.mark.asyncio
async def test_provider_failure_is_logged_as_safe_error(monkeypatch, database):
    factory, _ = database
    fake = FakeResendClient(fail=True)
    monkeypatch.setattr(email_service, "get_resend_client", lambda: fake)

    async with factory() as db:
        ok = await email_service.send_password_reset_email(
            db, recipient="farmer@example.com", reset_url="https://app/en/reset-password#token=SECRET"
        )
        await db.commit()
        log = (await db.execute(select(EmailLog))).scalar_one()

    assert ok is False
    assert log.status == "failed"
    assert "SECRET" not in (log.safe_error_message or "")
    assert "secret.example" not in (log.safe_error_message or "")
    assert "[url]" in log.safe_error_message


@pytest.mark.asyncio
async def test_webhook_rejects_invalid_signature(database, monkeypatch):
    from app.core.config import settings

    factory, db_override = database
    monkeypatch.setattr(settings, "resend_webhook_secret", "whsec_test_secret")
    app = FastAPI()
    app.include_router(email_webhooks.router)
    app.dependency_overrides[get_db] = db_override
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        res = await client.post(
            "/webhooks/resend",
            content=b'{"type":"email.delivered","data":{}}',
            headers={
                "svix-id": "msg_1",
                "svix-timestamp": "1",
                "svix-signature": "v1,invalid",
            },
        )
    assert res.status_code == 401
    assert res.json()["code"] == "INVALID_SIGNATURE"
    async with factory() as db:
        assert (await db.execute(select(EmailEvent))).scalars().all() == []


@pytest.mark.asyncio
async def test_webhook_event_updates_status_once(database):
    factory, _ = database
    await _user(factory)
    async with factory() as db:
        log = EmailLog(
            recipient_email="farmer@example.com",
            sender_email="no-reply@example.com",
            email_type="welcome",
            subject="Welcome",
            status="sent",
            resend_email_id="resend_abc",
        )
        db.add(log)
        await db.commit()

        payload = {
            "type": "email.delivered",
            "created_at": datetime.now(UTC).isoformat(),
            "data": {"email_id": "resend_abc", "message_id": "<x@y>"},
            "id": "evt_1",
        }
        assert await process_webhook_event(db, payload) is True
        assert await process_webhook_event(db, payload) is False
        await db.commit()
        updated = (await db.execute(select(EmailLog))).scalar_one()
        events = (await db.execute(select(EmailEvent))).scalars().all()
        assert updated.status == "delivered"
        assert updated.delivered_at is not None
        assert len(events) == 1


@pytest.mark.asyncio
async def test_bounce_creates_admin_alert(database):
    factory, _ = database
    async with factory() as db:
        db.add(
            EmailLog(
                recipient_email="farmer@example.com",
                sender_email="no-reply@example.com",
                email_type="welcome",
                subject="Welcome",
                status="sent",
                resend_email_id="resend_bounce",
            )
        )
        await db.commit()
        payload = {
            "type": "email.bounced",
            "created_at": datetime.now(UTC).isoformat(),
            "data": {"email_id": "resend_bounce", "bounce": {"type": "Permanent"}},
            "id": "evt_bounce",
        }
        await process_webhook_event(db, payload)
        await db.commit()
        alerts = (await db.execute(select(AdminAlert))).scalars().all()
        assert len(alerts) == 1
        assert alerts[0].alert_type == "email_bounced"


@pytest.mark.asyncio
async def test_late_sent_event_cannot_erase_a_terminal_outcome(database):
    factory, _ = database
    async with factory() as db:
        db.add(
            EmailLog(
                recipient_email="farmer@example.com",
                sender_email="no-reply@example.com",
                email_type="welcome",
                subject="Welcome",
                status="bounced",
                resend_email_id="resend_term",
            )
        )
        await db.commit()
        await process_webhook_event(
            db,
            {
                "type": "email.sent",
                "created_at": datetime.now(UTC).isoformat(),
                "data": {"email_id": "resend_term"},
                "id": "evt_late_sent",
            },
        )
        await db.commit()
        log = (await db.execute(select(EmailLog))).scalar_one()
        assert log.status == "bounced"


@pytest.mark.asyncio
async def test_disabled_push_preference_skips_outbox_job(database):
    from app.models import NotificationPreference

    factory, _ = database
    user_id = await _user(factory)
    async with factory() as db:
        db.add(NotificationPreference(user_id=user_id, push_enabled=False))
        await db.commit()
    async with factory() as db:
        await enqueue(
            db,
            channel="push",
            notification_type="bid_update",
            payload={"title": "Bid", "body": "x"},
            idempotency_key="push-skip-1",
            user_id=user_id,
        )
        await db.commit()
        await process_outbox(db)
        await db.commit()
        job = (await db.execute(select(NotificationOutbox))).scalar_one()
        assert job.status == "sent"
        assert job.attempts == 0


@pytest.mark.asyncio
async def test_outbox_retries_then_dead_letters(monkeypatch, database):
    factory, _ = database
    calls = []

    async def failing_dispatch(db, job):
        calls.append(job.id)
        raise RuntimeError("provider down")

    monkeypatch.setattr("app.services.email.email_queue._dispatch", failing_dispatch)
    async with factory() as db:
        job = await enqueue(
            db,
            channel="email",
            notification_type="welcome",
            payload={},
            idempotency_key="test-outbox-1",
        )
        await db.commit()
        assert job is not None

        await process_outbox(db)
        await db.commit()
        job = (await db.execute(select(NotificationOutbox))).scalar_one()
        assert job.attempts == 1
        assert job.next_retry_at is not None

        job.attempts = job.max_attempts - 1
        job.next_retry_at = datetime.now(UTC) - timedelta(seconds=1)
        await db.commit()
        await process_outbox(db)
        await db.commit()
        job = (await db.execute(select(NotificationOutbox))).scalar_one()
        assert job.status == "dead_letter"


@pytest.mark.asyncio
async def test_push_subscription_is_user_scoped(database, monkeypatch):
    factory, _ = database
    user_id = await _user(factory)

    async def _public_host(endpoint):
        return True

    monkeypatch.setattr(
        "app.services.push_service.validate_push_endpoint_host", _public_host
    )

    async def override_db():
        async with factory() as session:
            yield session

    async def current_user():
        async with factory() as db:
            return (await db.execute(select(User).where(User.id == user_id))).scalar_one()

    app = FastAPI()
    app.include_router(push.router)
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_user] = current_user

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=True)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post(
            "/push/subscribe",
            json={
                "endpoint": "https://push.example.com/device1",
                "keys": {"p256dh": "abc", "auth": "def"},
            },
        )
        assert res.status_code == 201
        res = await client.post(
            "/push/unsubscribe",
            json={"endpoint": "https://push.example.com/device1"},
        )
        assert res.status_code == 200

    async with factory() as db:
        assert (await db.execute(select(PushSubscription))).scalars().all() == []


@pytest.mark.asyncio
async def test_idempotency_key_is_sent_as_sdk_option(monkeypatch, database):
    factory, _ = database
    fake = FakeResendClient()
    monkeypatch.setattr(email_service, "get_resend_client", lambda: fake)
    async with factory() as db:
        await email_service.send_email(
            db,
            recipient="farmer@example.com",
            subject="Welcome",
            template_name="welcome",
            context={"user_name": "Test", "role": "farmer"},
            email_type="welcome",
            idempotency_key="idem-123",
        )
        await db.commit()
    assert fake.calls[0]["options"] == {"idempotency_key": "idem-123"}
    assert "headers" not in fake.calls[0]["params"]


@pytest.mark.asyncio
async def test_real_resend_client_uses_sdk_tags_and_idempotency_option(monkeypatch):
    import resend as sdk

    from app.services.email.resend_client import ResendClient

    captured = {}

    async def fake_sdk_send(params, options=None):
        captured["params"] = params
        captured["options"] = options
        return {"id": "abc"}

    monkeypatch.setattr(sdk.Emails, "send_async", fake_sdk_send)
    monkeypatch.setattr("app.services.email.resend_client.settings.resend_api_key", "re_test")
    client = ResendClient()
    await client.send_async(
        from_email="no-reply@example.com",
        to=["farmer@example.com"],
        subject="Hi",
        html="<p>Hi</p>",
        tags={"category": "welcome"},
        idempotency_key="idem-xyz",
    )
    assert captured["params"]["tags"] == [{"name": "category", "value": "welcome"}]
    assert captured["options"] == {"idempotency_key": "idem-xyz"}
    assert "headers" not in captured["params"]


def test_push_endpoint_validation_refuses_non_public_https():
    from app.services.push_service import validate_push_endpoint

    assert validate_push_endpoint("https://push.example.com/abc") is True
    assert validate_push_endpoint("http://push.example.com/abc") is False
    assert validate_push_endpoint("https://localhost/abc") is False
    assert validate_push_endpoint("https://127.0.0.1/abc") is False
    assert validate_push_endpoint("https://10.0.0.5/abc") is False


@pytest.mark.asyncio
async def test_disabled_preference_skips_outbox_job_without_retry(database):
    factory, _ = database
    user_id = await _user(factory)
    async with factory() as db:
        db.add(EmailPreference(user_id=user_id, bid_notifications_enabled=False))
        await db.commit()

    async with factory() as db:
        await enqueue(
            db,
            channel="email",
            notification_type="bid_update",
            payload={
                "recipient": "farmer@example.com",
                "subject": "Bid",
                "template_name": "bid_update",
                "context": {},
            },
            idempotency_key="skip-pref-1",
            user_id=user_id,
        )
        await db.commit()
        await process_outbox(db)
        await db.commit()
        job = (await db.execute(select(NotificationOutbox))).scalar_one()
        logs = (await db.execute(select(EmailLog))).scalars().all()
        assert job.status == "sent"
        assert job.attempts == 0
        assert logs == []


@pytest.mark.asyncio
async def test_email_preferences_are_user_scoped(database):
    factory, _ = database
    uid1 = await _user(factory, "one@example.com")
    uid2 = await _user(factory, "two@example.com")

    async with factory() as db:
        db.add(EmailPreference(user_id=uid1, bid_notifications_enabled=True))
        db.add(EmailPreference(user_id=uid2, bid_notifications_enabled=True))
        await db.commit()

    async def override_db():
        async with factory() as db:
            yield db

    async def current_user():
        async with factory() as db:
            return (await db.execute(select(User).where(User.id == uid1))).scalar_one()

    app = FastAPI()
    app.include_router(email_router.router)
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_user] = current_user

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        res = await client.patch(
            "/email/preferences", json={"bid_notifications_enabled": False}
        )
        assert res.status_code == 200

    async with factory() as db:
        p1 = (
            await db.execute(select(EmailPreference).where(EmailPreference.user_id == uid1))
        ).scalar_one()
        p2 = (
            await db.execute(select(EmailPreference).where(EmailPreference.user_id == uid2))
        ).scalar_one()
        assert p1.bid_notifications_enabled is False
        assert p2.bid_notifications_enabled is True
