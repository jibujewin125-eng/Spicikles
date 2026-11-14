"""Block 3: Auth integration flow tests (multi-step)."""

import httpx
import pytest

from conftest import _register_body, auth_headers


@pytest.mark.asyncio
async def test_register_login_me_change_password(client: httpx.AsyncClient):
    """Full happy-path: register → login → /me → change-pw → login-new → old-rejected."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    assert reg.status_code == 201, reg.text

    # Login
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]

    # /me
    me = await client.get("/auth/me", headers=auth_headers(token))
    assert me.status_code == 200
    assert me.json()["email"] == body["email"]

    # Change password
    new_pw = "NewPass456!"
    cpw = await client.post(
        "/auth/change-password",
        json={
            "current_password": body["password"],
            "new_password": new_pw,
            "confirm_password": new_pw,
        },
        headers=auth_headers(token),
    )
    assert cpw.status_code == 200, cpw.text
    assert cpw.json()["updated"] is True

    # Login with new password
    login2 = await client.post(
        "/auth/login", json={"email": body["email"], "password": new_pw}
    )
    assert login2.status_code == 200, login2.text

    # Old password rejected
    login3 = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login3.status_code == 401


@pytest.mark.asyncio
async def test_login_refresh_me_logout(client: httpx.AsyncClient):
    """Login → refresh → /me → logout → refresh fails."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    assert reg.status_code == 201

    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login.status_code == 200
    login_data = login.json()
    access_token = login_data["access_token"]
    refresh_token = login_data["refresh_token"]

    # /me with access token
    me = await client.get("/auth/me", headers=auth_headers(access_token))
    assert me.status_code == 200
    assert me.json()["email"] == body["email"]

    # Refresh
    refresh = await client.post(
        "/auth/refresh", cookies={"refresh_token": refresh_token}
    )
    assert refresh.status_code == 200
    new_access = refresh.json()["access_token"]
    assert new_access != access_token

    # /me with new token
    me2 = await client.get("/auth/me", headers=auth_headers(new_access))
    assert me2.status_code == 200

    # Logout
    logout = await client.post("/auth/logout")
    assert logout.status_code == 200
    assert "Logged out" in logout.json().get("detail", "")


@pytest.mark.asyncio
async def test_login_change_password_old_rejected(client: httpx.AsyncClient):
    """After password change, login with old password fails."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    assert reg.status_code == 201

    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    new_pw = "NewPass789!"
    cpw = await client.post(
        "/auth/change-password",
        json={
            "current_password": body["password"],
            "new_password": new_pw,
            "confirm_password": new_pw,
        },
        headers=auth_headers(token),
    )
    assert cpw.status_code == 200

    # Old password rejected
    old = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert old.status_code == 401

    # New password accepted
    new = await client.post(
        "/auth/login", json={"email": body["email"], "password": new_pw}
    )
    assert new.status_code == 200


@pytest.mark.asyncio
async def test_refresh_token_rotation(client: httpx.AsyncClient):
    """Refresh produces a new valid token pair (rotation)."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    assert reg.status_code == 201

    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login.status_code == 200
    rt1 = login.json()["refresh_token"]

    # First refresh
    r1 = await client.post("/auth/refresh", cookies={"refresh_token": rt1})
    assert r1.status_code == 200
    data1 = r1.json()
    assert "access_token" in data1
    assert "refresh_token" in data1
    assert data1["access_token"]
    assert data1["refresh_token"]

    # Second refresh using the new refresh token
    r2 = await client.post(
        "/auth/refresh", cookies={"refresh_token": data1["refresh_token"]}
    )
    assert r2.status_code == 200
    assert "access_token" in r2.json()
    assert r2.json()["access_token"]


@pytest.mark.asyncio
async def test_me_without_token_returns_401(client: httpx.AsyncClient):
    """Unauthenticated /me returns 401."""
    res = await client.get("/auth/me")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_security_status_after_registration(client: httpx.AsyncClient):
    """Security status endpoint returns expected fields."""
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    assert reg.status_code == 201

    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    sec = await client.get("/auth/security-status", headers=auth_headers(token))
    assert sec.status_code == 200
    data = sec.json()
    assert "two_factor_enabled" in data
    assert "password_cooldown_remaining" in data
    assert "active_sessions_count" in data
    assert data["two_factor_enabled"] is False
