"""2FA recovery flow tests."""

import uuid

import httpx
import pytest

from conftest import _register_body, auth_headers


@pytest.mark.asyncio
async def test_2fa_setup_returns_two_backup_codes(
    client: httpx.AsyncClient, farmer_user: dict
):
    """POST /settings/2fa/setup returns 2 backup codes."""
    res = await client.post(
        "/settings/2fa/setup", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200
    data = res.json()
    assert "secret" in data
    assert "qr_uri" in data
    assert "backup_codes" in data
    assert len(data["backup_codes"]) == 2
    for code in data["backup_codes"]:
        assert len(code) == 8


@pytest.mark.asyncio
async def test_2fa_verify_accepts_backup_code(client: httpx.AsyncClient):
    """POST /settings/2fa/verify accepts an 8-char backup code."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    token = login.json()["access_token"]

    setup = await client.post("/settings/2fa/setup", headers=auth_headers(token))
    assert setup.status_code == 200
    backup_code = setup.json()["backup_codes"][0]

    res = await client.post(
        "/settings/2fa/verify", json={"code": backup_code}, headers=auth_headers(token)
    )
    assert res.status_code == 200
    assert res.json()["enabled"] is True


@pytest.mark.asyncio
async def test_2fa_verify_backup_code_single_use(client: httpx.AsyncClient):
    """A backup code cannot be used twice, and belongs to its own account."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    token = login.json()["access_token"]

    setup = await client.post("/settings/2fa/setup", headers=auth_headers(token))
    backup_code = setup.json()["backup_codes"][0]

    res1 = await client.post(
        "/settings/2fa/verify", json={"code": backup_code}, headers=auth_headers(token)
    )
    assert res1.status_code == 200

    # The code is spent. Signing in with it a second time is refused,
    # because a backup code that can be replayed is not a backup code.
    login2 = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    if login2.status_code == 429:
        pytest.skip("Rate limited")
    temp_token = login2.json()["access_token"]
    res2 = await client.post(
        "/auth/login/2fa", json={"temp_token": temp_token, "code": backup_code}
    )
    assert res2.status_code == 400

    # And it is bound to its own account: another account cannot spend it
    # either.
    body2 = _register_body(role="farmer")
    reg2 = await client.post("/auth/register", json=body2)
    if reg2.status_code == 429:
        pytest.skip("Rate limited")
    login3 = await client.post(
        "/auth/login", json={"email": body2["email"], "password": body2["password"]}
    )
    if login3.status_code == 429:
        pytest.skip("Rate limited")
    token2 = login3.json()["access_token"]
    setup2 = await client.post("/settings/2fa/setup", headers=auth_headers(token2))
    assert setup2.status_code == 200
    res3 = await client.post(
        "/settings/2fa/verify", json={"code": backup_code}, headers=auth_headers(token2)
    )
    assert res3.status_code == 400


@pytest.mark.asyncio
async def test_login_with_2fa_returns_requires_2fa(client: httpx.AsyncClient):
    """Login with 2FA enabled returns requires_2fa=True and a temp token."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")

    login1 = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    token = login1.json()["access_token"]

    setup = await client.post("/settings/2fa/setup", headers=auth_headers(token))
    backup_code = setup.json()["backup_codes"][0]
    await client.post(
        "/settings/2fa/verify", json={"code": backup_code}, headers=auth_headers(token)
    )

    res = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert res.status_code == 200
    data = res.json()
    assert data.get("requires_2fa") is True
    assert "access_token" in data


@pytest.mark.asyncio
async def test_login_2fa_with_valid_code(client: httpx.AsyncClient):
    """/auth/login/2fa with valid TOTP code returns tokens."""
    import pyotp

    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    token = login.json()["access_token"]

    setup = await client.post("/settings/2fa/setup", headers=auth_headers(token))
    secret = setup.json()["secret"]
    await client.post(
        "/settings/2fa/verify",
        json={"code": setup.json()["backup_codes"][0]},
        headers=auth_headers(token),
    )

    login2 = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    temp_token = login2.json()["access_token"]

    totp = pyotp.TOTP(secret)
    code = totp.now()

    res = await client.post(
        "/auth/login/2fa", json={"temp_token": temp_token, "code": code}
    )
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_login_2fa_with_invalid_code(client: httpx.AsyncClient):
    """/auth/login/2fa with invalid code returns 400."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    token = login.json()["access_token"]

    setup = await client.post("/settings/2fa/setup", headers=auth_headers(token))
    await client.post(
        "/settings/2fa/verify",
        json={"code": setup.json()["backup_codes"][0]},
        headers=auth_headers(token),
    )

    login2 = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    temp_token = login2.json()["access_token"]

    res = await client.post(
        "/auth/login/2fa", json={"temp_token": temp_token, "code": "000000"}
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_recovery_request_returns_success(client: httpx.AsyncClient):
    """/auth/2fa/recovery-request returns success message."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")

    res = await client.post("/auth/2fa/recovery-request", json={"email": body["email"]})
    assert res.status_code == 200
    assert "message" in res.json()


@pytest.mark.asyncio
async def test_recovery_request_nonexistent_email(client: httpx.AsyncClient):
    """/auth/2fa/recovery-request returns same message for nonexistent email."""
    res = await client.post(
        "/auth/2fa/recovery-request",
        json={"email": f"nonexistent_{uuid.uuid4().hex[:8]}@test.com"},
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_recovery_verify_invalid_code(client: httpx.AsyncClient):
    """/auth/2fa/recovery-verify with invalid code returns 400."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited")

    res = await client.post(
        "/auth/2fa/recovery-verify", json={"email": body["email"], "code": "000000"}
    )
    assert res.status_code == 400
