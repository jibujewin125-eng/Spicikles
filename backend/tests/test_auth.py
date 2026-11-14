import uuid

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_register_success(client: httpx.AsyncClient):
    email = f"test_{uuid.uuid4().hex[:8]}@test.com"
    res = await client.post(
        "/auth/register",
        json={
            "email": email,
            "password": "TestPass123!",
            "confirm_password": "TestPass123!",
            "role": "farmer",
            "name": "TestFarmer",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert "user_id" in data
    assert data["role"] == "farmer"


@pytest.mark.asyncio
async def test_register_password_mismatch(client: httpx.AsyncClient):
    email = f"test_{uuid.uuid4().hex[:8]}@test.com"
    res = await client.post(
        "/auth/register",
        json={
            "email": email,
            "password": "TestPass123!",
            "confirm_password": "DifferentPass!",
            "role": "farmer",
        },
    )
    assert res.status_code == 400
    detail = str(res.json().get("detail", ""))
    assert "Passwords do not match" in detail or "password" in detail.lower()


@pytest.mark.asyncio
async def test_register_duplicate_email(client: httpx.AsyncClient):
    email = f"dup_{uuid.uuid4().hex[:8]}@test.com"
    body = {
        "email": email,
        "password": "TestPass123!",
        "confirm_password": "TestPass123!",
        "role": "farmer",
    }
    r1 = await client.post("/auth/register", json=body)
    if r1.status_code == 429:
        pytest.skip("Rate limited")
    res = await client.post("/auth/register", json=body)
    assert res.status_code in (409, 429)


@pytest.mark.asyncio
async def test_login_success(client: httpx.AsyncClient):
    email = f"login_{uuid.uuid4().hex[:8]}@test.com"
    r = await client.post(
        "/auth/register",
        json={
            "email": email,
            "password": "TestPass123!",
            "confirm_password": "TestPass123!",
            "role": "farmer",
        },
    )
    if r.status_code == 429:
        pytest.skip("Rate limited on register")
    res = await client.post(
        "/auth/login", json={"email": email, "password": "TestPass123!"}
    )
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"


@pytest.mark.asyncio
async def test_login_wrong_password(client: httpx.AsyncClient):
    email = f"wrong_{uuid.uuid4().hex[:8]}@test.com"
    r = await client.post(
        "/auth/register",
        json={
            "email": email,
            "password": "TestPass123!",
            "confirm_password": "TestPass123!",
            "role": "farmer",
        },
    )
    if r.status_code == 429:
        pytest.skip("Rate limited")
    res = await client.post(
        "/auth/login", json={"email": email, "password": "WrongPass123!"}
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_login_nonexistent_user(client: httpx.AsyncClient):
    res = await client.post(
        "/auth/login",
        json={
            "email": f"ghost_{uuid.uuid4().hex[:8]}@test.com",
            "password": "TestPass123!",
        },
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_me_with_valid_token(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.get("/auth/me", headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 200
    data = res.json()
    assert data["email"] == farmer_user["email"]
    assert data["role"] == "farmer"
    assert "id" in data


@pytest.mark.asyncio
async def test_me_without_token(client: httpx.AsyncClient):
    res = await client.get("/auth/me")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_change_password_success(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.post(
        "/auth/change-password",
        json={
            "current_password": farmer_user["password"],
            "new_password": "NewPass456!",
            "confirm_password": "NewPass456!",
        },
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 200
    assert res.json()["updated"] is True


@pytest.mark.asyncio
async def test_change_password_wrong_current(
    client: httpx.AsyncClient, farmer_user: dict
):
    res = await client.post(
        "/auth/change-password",
        json={
            "current_password": "WrongPass999!",
            "new_password": "NewPass456!",
            "confirm_password": "NewPass456!",
        },
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code in (400, 429)


@pytest.mark.asyncio
async def test_refresh_token_rotation(client: httpx.AsyncClient):
    email = f"refresh_{uuid.uuid4().hex[:8]}@test.com"
    r = await client.post(
        "/auth/register",
        json={
            "email": email,
            "password": "TestPass123!",
            "confirm_password": "TestPass123!",
            "role": "farmer",
        },
    )
    if r.status_code == 429:
        pytest.skip("Rate limited")
    login_res = await client.post(
        "/auth/login", json={"email": email, "password": "TestPass123!"}
    )
    if login_res.status_code == 429:
        pytest.skip("Rate limited on login")

    refresh_token = login_res.json()["refresh_token"]

    res = await client.post("/auth/refresh", cookies={"refresh_token": refresh_token})
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["access_token"]
    assert data["refresh_token"]


@pytest.mark.asyncio
async def test_security_status(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.get(
        "/auth/security-status", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 200
    data = res.json()
    assert "password_cooldown_remaining" in data
    assert "two_factor_enabled" in data
    assert "active_sessions_count" in data
