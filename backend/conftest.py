import uuid
import pytest
import pytest_asyncio
import httpx
from faker import Faker

fake = Faker()

BASE_URL = "http://localhost:8000"


@pytest_asyncio.fixture
async def client():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=30.0) as c:
        yield c


def _register_body(email=None, password="TestPass123!", role="farmer", name=None):
    return {
        "email": email or f"test_{uuid.uuid4().hex[:8]}@test.com",
        "password": password,
        "confirm_password": password,
        "role": role,
        "name": name or fake.name(),
    }


@pytest_asyncio.fixture
async def farmer_user(client):
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited on register")
    login = await client.post("/auth/login", json={"email": body["email"], "password": body["password"]})
    if login.status_code == 429:
        pytest.skip("Rate limited on login")
    data = login.json()
    token = data["access_token"]
    return {"email": body["email"], "password": body["password"], "token": token, "name": body["name"]}


@pytest_asyncio.fixture
async def trader_user(client):
    body = _register_body(role="trader")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited on register")
    login = await client.post("/auth/login", json={"email": body["email"], "password": body["password"]})
    if login.status_code == 429:
        pytest.skip("Rate limited on login")
    data = login.json()
    token = data["access_token"]
    return {"email": body["email"], "password": body["password"], "token": token, "name": body["name"]}


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}
