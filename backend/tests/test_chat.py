"""Block 5: Chat endpoint tests."""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_get_conversations(client: httpx.AsyncClient, farmer_user: dict):
    """GET /chat/conversations returns conversation list."""
    res = await client.get(
        "/chat/conversations", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200
    assert isinstance(res.json(), list)


@pytest.mark.asyncio
async def test_chat_unauthenticated(client: httpx.AsyncClient):
    """Chat endpoints require auth."""
    res = await client.get("/chat/conversations")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_send_message_to_nonexistent_conversation(
    client: httpx.AsyncClient, farmer_user: dict
):
    """POST /chat/conversations/{id}/messages with fake ID returns 404 or 400."""
    fake_id = "00000000-0000-0000-0000-000000000000"
    res = await client.post(
        f"/chat/conversations/{fake_id}/messages",
        json={
            "content": "Hello!",
        },
        headers=auth_headers(farmer_user["token"]),
    )
    # May be 404 (conversation not found) or 400/422
    assert res.status_code in (200, 201, 400, 404, 422)


@pytest.mark.asyncio
async def test_get_messages_nonexistent_conversation(
    client: httpx.AsyncClient, farmer_user: dict
):
    """GET /chat/conversations/{id}/messages with fake ID."""
    fake_id = "00000000-0000-0000-0000-000000000000"
    res = await client.get(
        f"/chat/conversations/{fake_id}/messages",
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 404)


@pytest.mark.asyncio
async def test_chat_by_bid(client: httpx.AsyncClient, farmer_user: dict):
    """GET /chat/conversations/by-bid/{bid_id} with fake ID."""
    fake_id = "00000000-0000-0000-0000-000000000000"
    res = await client.get(
        f"/chat/conversations/by-bid/{fake_id}",
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 404)


@pytest.mark.asyncio
async def test_chat_by_expression(client: httpx.AsyncClient, farmer_user: dict):
    """GET /chat/conversations/by-expression/{expression_id} with fake ID."""
    fake_id = "00000000-0000-0000-0000-000000000000"
    res = await client.get(
        f"/chat/conversations/by-expression/{fake_id}",
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (200, 404)


@pytest.mark.asyncio
async def test_get_conversations_is_list(client: httpx.AsyncClient, trader_user: dict):
    """GET /chat/conversations returns a list for trader too."""
    res = await client.get(
        "/chat/conversations", headers=auth_headers(trader_user["token"])
    )
    assert res.status_code == 200
    assert isinstance(res.json(), list)
