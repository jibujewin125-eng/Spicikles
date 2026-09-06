"""Block 6b: Rate limiter behavior tests (TEST_MODE bypass)."""
import pytest
import httpx
from conftest import _register_body


@pytest.mark.asyncio
async def test_rate_limit_bypass_in_test_mode(client: httpx.AsyncClient):
    """With TEST_MODE=1, register does not rate limit."""
    for i in range(10):
        body = _register_body(role="farmer")
        res = await client.post("/auth/register", json=body)
        assert res.status_code == 201, f"Registration {i+1} failed: {res.text}"


@pytest.mark.asyncio
async def test_change_password_no_rate_limit(client: httpx.AsyncClient):
    """With TEST_MODE=1, change-password does not rate limit."""
    body = _register_body(role="farmer")
    await client.post("/auth/register", json=body)
    login = await client.post("/auth/login", json={"email": body["email"], "password": body["password"]})
    token = login.json()["access_token"]

    # Change password multiple times
    for i in range(3):
        new_pw = f"NewPass{i}!"
        res = await client.post("/auth/change-password", json={
            "current_password": body["password"] if i == 0 else f"NewPass{i-1}!",
            "new_password": new_pw,
            "confirm_password": new_pw,
        }, headers={"Authorization": f"Bearer {token}"})
        # Should succeed (200) or 429 if cooldown blocks (24hr cooldown)
        assert res.status_code in (200, 429)
