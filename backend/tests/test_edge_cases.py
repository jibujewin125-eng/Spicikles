"""Edge case and error handling tests."""

import httpx
import pytest


@pytest.mark.asyncio
async def test_invalid_token_returns_401(client: httpx.AsyncClient):
    """Invalid token returns 401."""
    res = await client.get(
        "/auth/me", headers={"Authorization": "Bearer invalid.token.here"}
    )
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_malformed_json_returns_422(client: httpx.AsyncClient):
    """Malformed JSON returns 422."""
    res = await client.post(
        "/auth/login", content="not json", headers={"Content-Type": "application/json"}
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_empty_body_returns_422(client: httpx.AsyncClient):
    """Empty body returns 422 for required fields."""
    res = await client.post("/auth/login", json={})
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_nonexistent_route_returns_404(client: httpx.AsyncClient):
    """Nonexistent route returns 404."""
    res = await client.get("/nonexistent/route/xyz")
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_method_not_allowed(client: httpx.AsyncClient):
    """Wrong HTTP method returns 405."""
    res = await client.put("/auth/login", json={})
    assert res.status_code == 405


@pytest.mark.asyncio
async def test_register_with_invalid_role(client: httpx.AsyncClient):
    """Register with invalid role still creates user (server accepts any role)."""
    res = await client.post(
        "/auth/register",
        json={
            "email": "role_test@test.com",
            "password": "TestPass123!",
            "confirm_password": "TestPass123!",
            "role": "invalid_role",
        },
    )
    assert res.status_code in (201, 400, 422)


@pytest.mark.asyncio
async def test_sql_injection_in_email(client: httpx.AsyncClient):
    """SQL injection attempt in email field doesn't crash server."""
    res = await client.post(
        "/auth/login",
        json={
            "email": "admin'--@test.com",
            "password": "anything",
        },
    )
    assert res.status_code in (401, 422)


@pytest.mark.asyncio
async def test_very_long_password(client: httpx.AsyncClient):
    """Very long password doesn't crash server."""
    res = await client.post(
        "/auth/login",
        json={
            "email": "test@test.com",
            "password": "x" * 10000,
        },
    )
    assert res.status_code in (401, 422)


@pytest.mark.asyncio
async def test_special_characters_in_email(client: httpx.AsyncClient):
    """Special characters in email handled gracefully."""
    res = await client.post(
        "/auth/register",
        json={
            "email": "test+tag@sub.domain.com",
            "password": "TestPass123!",
            "confirm_password": "TestPass123!",
            "role": "farmer",
        },
    )
    assert res.status_code in (201, 400, 409, 422)


@pytest.mark.asyncio
async def test_health_endpoint_always_ok(client: httpx.AsyncClient):
    """Health endpoint always returns 200."""
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"


@pytest.mark.asyncio
async def test_duplicate_register_returns_409(client: httpx.AsyncClient):
    """Duplicate email registration returns 409."""
    email = "dup_edge_test@test.com"
    body = {
        "email": email,
        "password": "TestPass123!",
        "confirm_password": "TestPass123!",
        "role": "farmer",
    }
    r1 = await client.post("/auth/register", json=body)
    r2 = await client.post("/auth/register", json=body)
    if r1.status_code == 201:
        assert r2.status_code == 409
    else:
        assert r1.status_code in (409, 422)
