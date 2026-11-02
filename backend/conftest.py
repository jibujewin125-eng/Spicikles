"""Shared fixtures for the backend test suite.

Two families of tests live here:

* **Offline tests** (permission matrix, startup safety, token contract,
  verification sync, ...) never touch a database. They run anywhere.
* **Live-server tests** POST/PUT real rows into whatever database the running
  backend is configured with. They are BLOCKED unless the operator proves the
  target is a disposable, isolated environment (see ``_assert_isolated_target``).

The guard makes it impossible to run the DB-mutating suite against the
configured application database by accident: without explicit isolation
evidence the affected tests FAIL loudly (never silently, never skipped-and-
counted-as-passing), and no test ever auto-falls back to the application
database.
"""

import os
import uuid

import httpx
import pytest
import pytest_asyncio
from faker import Faker

fake = Faker()

# The backend the live tests talk to. Only meaningful together with the
# isolation proof below; defaults to the documented local port.
BASE_URL = os.getenv("TEST_BACKEND_BASE_URL", "http://localhost:8000")

_TRUTHY = {"1", "true", "yes"}


def _database_name_from_url(url: str) -> str:
    """Extract just the database name from a DSN — the URL itself is never printed."""
    if "/" not in url:
        return ""
    return url.rsplit("/", 1)[-1].split("?")[0].strip().lower()


def _assert_isolated_target() -> None:
    """Refuse to run DB-mutating tests against an unidentifiable database.

    Evidence required from the operator before any row is written:

    1. ``ALLOW_LIVE_DB_TESTS`` set to 1/true — a deliberate, informed opt-in;
    2. ``TEST_DATABASE_URL`` whose *database name* contains ``test`` — proof
       the backend the tests talk to was started against a disposable DB.

    The URLs are never echoed, and a failure names what is missing. Running
    the server this suite calls against a shared or production database with
    these variables set is operator error and is forbidden by the runbook.
    """
    problems = []
    if os.getenv("ALLOW_LIVE_DB_TESTS", "").strip().lower() not in _TRUTHY:
        problems.append("ALLOW_LIVE_DB_TESTS is not set to 1/true")
    db_url = os.getenv("TEST_DATABASE_URL", "")
    db_name = _database_name_from_url(db_url) if db_url else ""
    if not db_name or "test" not in db_name:
        problems.append("TEST_DATABASE_URL is missing or its database name does not contain 'test'")
    if problems:
        pytest.fail(
            "LIVE-DB TESTS BLOCKED by the safety guard: " + "; ".join(problems)
            + ". Start the backend against a disposable test database, then run "
            "pytest with ALLOW_LIVE_DB_TESTS=1 and TEST_DATABASE_URL pointing at "
            "that same test database. See backend/docs/MIGRATION_RUNBOOK.md.",
            pytrace=False,
        )


@pytest_asyncio.fixture
async def client():
    _assert_isolated_target()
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
