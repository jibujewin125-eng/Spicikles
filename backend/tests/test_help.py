"""Help widget endpoints.

Live-server tests, like every other suite here: they run against the dev
backend on :8000, which means the in-memory rate limiter is live. Cases that
consume the per-IP budget are kept deliberately few, and the ones that never
file a ticket are separated so a rerun does not quietly skip.

The important property under test is enumeration safety: a wrong code, an
unknown address and a real address without 2FA must all collapse into the
same answer.
"""

import httpx
import pytest


@pytest.mark.asyncio
async def test_submit_anonymous_ticket(client: httpx.AsyncClient):
    """POST /help/submit files an anonymous ticket and never leaks linkage."""
    res = await client.post(
        "/help/submit",
        json={
            "topic": "cannot_sign_in",
            "message": "Password stopped working after the app update.",
            "email": "anon_help@example.com",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["status"] == "ok"
    assert data["ticket_id"]
    # The submitter is never told whether the address matched an account.
    assert "linked" not in data
    assert "user" not in data


@pytest.mark.asyncio
async def test_submit_rejects_bad_topic_and_long_message(client: httpx.AsyncClient):
    """Bounded input: unknown topic or over-length message is a 422."""
    res = await client.post(
        "/help/submit",
        json={
            "topic": "nonsense",
            "message": "hello",
            "email": "anon_help@example.com",
        },
    )
    assert res.status_code == 422

    res = await client.post(
        "/help/submit",
        json={
            "topic": "other",
            "message": "x" * 2001,
            "email": "anon_help@example.com",
        },
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_threads_require_a_session(client: httpx.AsyncClient):
    """GET /help/threads without any session is refused, not empty."""
    res = await client.get("/help/threads")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_unlock_fails_generically_for_unknown_address(client: httpx.AsyncClient):
    """An address that belongs to nobody gets the same refused answer as a wrong code."""
    res = await client.post(
        "/help/threads/unlock",
        json={
            "email": "definitely_not_registered@example.com",
            "code": "000000",
        },
    )
    assert res.status_code == 401
    assert res.json()["detail"]["code"] == "SUPPORT_UNLOCK_FAILED"


@pytest.mark.asyncio
async def test_admin_inbox_needs_authorization(client: httpx.AsyncClient):
    """The support inbox is administrative: anonymous reads are refused."""
    res = await client.get("/admin/support")
    assert res.status_code in (401, 403)
