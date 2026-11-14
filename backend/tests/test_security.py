"""2FA and security tests."""

import httpx
import pyotp
import pytest

from conftest import auth_headers


def _get_valid_code(secret: str) -> str:
    """Generate a valid TOTP code from a secret."""
    totp = pyotp.TOTP(secret)
    return totp.now()


async def _login_with_2fa(client: httpx.AsyncClient, user: dict, secret: str) -> str:
    """Sign in to an account that has 2FA enabled, and return its token.

    Enabling 2FA revokes every session the account holds (F-02): the
    access token that made the change no longer verifies, and
    ``get_current_user`` answers 401 "Session has been revoked". The way
    back in is the two-step sign-in - ``/auth/login`` hands out a
    short-lived "pending" token, and ``/auth/login/2fa`` exchanges that
    token plus a live code for a full session.
    """
    login = await client.post(
        "/auth/login", json={"email": user["email"], "password": user["password"]}
    )
    assert login.status_code == 200, f"login returned {login.status_code}: {login.text}"
    pending = login.json()
    assert pending["requires_2fa"] is True

    res = await client.post(
        "/auth/login/2fa",
        json={
            "temp_token": pending["access_token"],
            "code": _get_valid_code(secret),
        },
    )
    assert res.status_code == 200, f"2fa login returned {res.status_code}: {res.text}"
    return res.json()["access_token"]


@pytest.mark.asyncio
async def test_2fa_setup_returns_secret_and_qr(
    client: httpx.AsyncClient, farmer_user: dict
):
    """POST /settings/2fa/setup returns secret, qr_uri, backup_codes."""
    res = await client.post(
        "/settings/2fa/setup", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200
    data = res.json()
    assert "secret" in data
    assert "qr_uri" in data
    assert "backup_codes" in data
    assert len(data["backup_codes"]) > 0


@pytest.mark.asyncio
async def test_2fa_verify_enables_2fa(client: httpx.AsyncClient, farmer_user: dict):
    """POST /settings/2fa/verify enables 2FA after setup with valid TOTP code."""
    setup = await client.post(
        "/settings/2fa/setup", headers=auth_headers(farmer_user["token"])
    )
    secret = setup.json()["secret"]

    code = _get_valid_code(secret)
    res = await client.post(
        "/settings/2fa/verify",
        json={"code": code},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200
    assert res.json()["enabled"] is True


@pytest.mark.asyncio
async def test_2fa_verify_rejects_invalid_code(
    client: httpx.AsyncClient, farmer_user: dict
):
    """POST /settings/2fa/verify rejects an invalid TOTP code."""
    await client.post("/settings/2fa/setup", headers=auth_headers(farmer_user["token"]))

    res = await client.post(
        "/settings/2fa/verify",
        json={"code": "000000"},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_2fa_disable(client: httpx.AsyncClient, farmer_user: dict):
    """POST /settings/2fa/disable disables 2FA with valid code."""
    setup = await client.post(
        "/settings/2fa/setup", headers=auth_headers(farmer_user["token"])
    )
    secret = setup.json()["secret"]

    code = _get_valid_code(secret)
    await client.post(
        "/settings/2fa/verify",
        json={"code": code},
        headers=auth_headers(farmer_user["token"]),
    )

    # Enabling 2FA revoked the session that enabled it, so the account
    # has to sign in again - with its second factor - before it can
    # disable it.
    token = await _login_with_2fa(client, farmer_user, secret)

    disable_code = _get_valid_code(secret)
    res = await client.post(
        "/settings/2fa/disable",
        json={"code": disable_code},
        headers=auth_headers(token),
    )
    assert res.status_code == 200
    assert res.json()["disabled"] is True


@pytest.mark.asyncio
async def test_2fa_setup_fails_if_already_enabled(
    client: httpx.AsyncClient, farmer_user: dict
):
    """2FA setup fails if already enabled."""
    setup = await client.post(
        "/settings/2fa/setup", headers=auth_headers(farmer_user["token"])
    )
    secret = setup.json()["secret"]

    code = _get_valid_code(secret)
    await client.post(
        "/settings/2fa/verify",
        json={"code": code},
        headers=auth_headers(farmer_user["token"]),
    )

    token = await _login_with_2fa(client, farmer_user, secret)

    res = await client.post("/settings/2fa/setup", headers=auth_headers(token))
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_2fa_disable_fails_if_not_enabled(
    client: httpx.AsyncClient, farmer_user: dict
):
    """2FA disable fails if not enabled."""
    res = await client.post(
        "/settings/2fa/disable",
        json={"code": "123456"},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_security_status_shows_2fa_enabled(
    client: httpx.AsyncClient, farmer_user: dict
):
    """Security status reflects 2FA state."""
    sec = await client.get(
        "/auth/security-status", headers=auth_headers(farmer_user["token"])
    )
    assert sec.status_code == 200
    assert sec.json()["two_factor_enabled"] is False

    setup = await client.post(
        "/settings/2fa/setup", headers=auth_headers(farmer_user["token"])
    )
    secret = setup.json()["secret"]

    code = _get_valid_code(secret)
    await client.post(
        "/settings/2fa/verify",
        json={"code": code},
        headers=auth_headers(farmer_user["token"]),
    )

    # The session was revoked when 2FA was enabled; sign in again to read
    # the status of the account that now carries a second factor.
    token = await _login_with_2fa(client, farmer_user, secret)

    sec2 = await client.get("/auth/security-status", headers=auth_headers(token))
    assert sec2.status_code == 200
    assert sec2.json()["two_factor_enabled"] is True


@pytest.mark.asyncio
async def test_account_deactivate(client: httpx.AsyncClient, farmer_user: dict):
    """POST /settings/account/deactivate deactivates account."""
    res = await client.post(
        "/settings/account/deactivate",
        json={"password": farmer_user["password"]},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200
    assert (
        res.json().get("deactivated") is True
        or "deactivated" in str(res.json()).lower()
    )


@pytest.mark.asyncio
async def test_account_deactivate_wrong_password(
    client: httpx.AsyncClient, farmer_user: dict
):
    """Account deactivate fails with wrong password."""
    res = await client.post(
        "/settings/account/deactivate",
        json={"password": "WrongPass999!"},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 400
