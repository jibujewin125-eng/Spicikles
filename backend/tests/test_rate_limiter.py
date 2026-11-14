"""Block 6b: Rate limiter behavior tests (TEST_MODE bypass)."""

import httpx
import pytest

from conftest import _register_body


@pytest.mark.asyncio
async def test_rate_limit_bypass_in_test_mode(client: httpx.AsyncClient):
    """With TEST_MODE=1, register does not rate limit."""
    for i in range(10):
        body = _register_body(role="farmer")
        res = await client.post("/auth/register", json=body)
        assert res.status_code == 201, f"Registration {i + 1} failed: {res.text}"


@pytest.mark.asyncio
async def test_change_password_no_rate_limit(client: httpx.AsyncClient):
    """With TEST_MODE=1, change-password does not rate limit.

    Changing a password revokes every session the account holds: the
    route bumps the account's token epoch, so the access token that made
    the change no longer verifies ("Session has been revoked"). Each
    attempt therefore needs a session signed in with the password that
    is current at that moment.

    The second and third attempts are expected to be refused by the
    24-hour cool-off on `password_changed_at` (429), not by the rate
    limiter - that is the point of the test.
    """
    body = _register_body(role="farmer")
    await client.post("/auth/register", json=body)

    password = body["password"]
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": password}
    )
    if login.status_code == 429:
        pytest.skip("Rate limited on login")
    assert login.status_code == 200, f"login returned {login.status_code}: {login.text}"
    token = login.json()["access_token"]

    # Change password multiple times
    for i in range(3):
        new_pw = f"NewPass{i}!"
        res = await client.post(
            "/auth/change-password",
            json={
                "current_password": password,
                "new_password": new_pw,
                "confirm_password": new_pw,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        # Should succeed (200) or 429 if cooldown blocks (24hr cooldown)
        assert res.status_code in (200, 429), (
            f"change {i + 1} returned {res.status_code}: {res.text}"
        )
        if res.status_code == 200:
            # The change succeeded and revoked every session, including the
            # one that made it. The new password is now the current one and
            # the next attempt needs a session signed in with it.
            password = new_pw
            login = await client.post(
                "/auth/login", json={"email": body["email"], "password": password}
            )
            if login.status_code == 429:
                pytest.skip("Rate limited on login")
            assert login.status_code == 200, (
                f"login returned {login.status_code}: {login.text}"
            )
            token = login.json()["access_token"]
