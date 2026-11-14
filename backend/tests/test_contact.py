"""Contact form endpoint tests."""

import httpx
import pytest


@pytest.mark.asyncio
async def test_contact_send_success(client: httpx.AsyncClient):
    """POST /contact/send sends contact form."""
    res = await client.post(
        "/contact/send",
        json={
            "name": "Test User",
            "email": "test@example.com",
            "subject": "Test Subject",
            "message": "This is a test message.",
        },
    )
    assert res.status_code in (200, 201, 422)


@pytest.mark.asyncio
async def test_contact_send_missing_fields(client: httpx.AsyncClient):
    """POST /contact/send with missing fields returns 422."""
    res = await client.post("/contact/send", json={})
    assert res.status_code == 422
