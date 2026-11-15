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

import asyncio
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
        problems.append(
            "TEST_DATABASE_URL is missing or its database name does not contain 'test'"
        )
    if problems:
        pytest.fail(
            "LIVE-DB TESTS BLOCKED by the safety guard: "
            + "; ".join(problems)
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


# Every account this suite creates, so it can be removed again when the run
# ends. The suite registers real accounts over HTTP against whatever backend
# it is pointed at, and left behind they accumulate in that database - a run
# pointed at the production database leaves its throwaways there for good.
_REGISTERED_EMAILS: list[str] = []


def _register_body(email=None, password="TestPass123!", role="farmer", name=None):
    if email is None:
        email = f"test_{uuid.uuid4().hex[:8]}@test.com"
        # Remembered so the session cleanup can remove it again.
        _REGISTERED_EMAILS.append(email)
    return {
        "email": email,
        "password": password,
        "confirm_password": password,
        "role": role,
        "name": name or fake.name(),
    }


@pytest.fixture(scope="session", autouse=True)
def _remove_registered_accounts():
    """Delete the accounts this suite created, so it leaves nothing behind.

    The suite talks to a live backend over HTTP, so the accounts it
    registers are real rows in whatever database that backend uses. This
    removes them at the end of the run.
    """
    yield
    if not _REGISTERED_EMAILS:
        return
    try:
        from sqlalchemy import text
        from sqlalchemy.ext.asyncio import create_async_engine

        async def _delete():
            engine = create_async_engine(os.environ["TEST_DATABASE_URL"])
            try:
                async with engine.begin() as conn:
                    placeholders = ", ".join(
                        f":e{i}" for i in range(len(_REGISTERED_EMAILS))
                    )
                    params = {
                        f"e{i}": email for i, email in enumerate(_REGISTERED_EMAILS)
                    }
                    await conn.execute(
                        text(f"DELETE FROM users WHERE email IN ({placeholders})"),
                        params,
                    )
            finally:
                await engine.dispose()

        asyncio.run(_delete())
    except Exception as e:  # noqa: BLE001 — a failure to clean up must not
        # fail the run, and the isolation guard may have stopped the suite
        # before it ever reached a database.
        print(f"[conftest] could not remove the test accounts: {e}")


@pytest_asyncio.fixture
async def farmer_user(client):
    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited on register")
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    if login.status_code == 429:
        pytest.skip("Rate limited on login")
    data = login.json()
    token = data["access_token"]
    return {
        "email": body["email"],
        "password": body["password"],
        "token": token,
        "name": body["name"],
    }


@pytest_asyncio.fixture
async def trader_user(client):
    body = _register_body(role="trader")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited on register")
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    if login.status_code == 429:
        pytest.skip("Rate limited on login")
    data = login.json()
    token = data["access_token"]
    return {
        "email": body["email"],
        "password": body["password"],
        "token": token,
        "name": body["name"],
    }


async def _promote_to_admin(email: str, admin_role: str) -> None:
    """Promote an account to administrator and grant it a role, in the DB.

    Two things are deliberately not reachable over HTTP:

    * the account type - the registration schema restricts it to 'farmer'
      or 'trader', and the role-change endpoint refuses to promote anyone
      to 'admin';
    * the administrative role - only a super administrator may grant one,
      and only through the audited console.

    A test that has to set up a *limited* administrator therefore cannot
    use the API, and these writes are the only way in. The isolation guard
    has already proved the target is a disposable test database.
    """
    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import create_async_engine

    engine = create_async_engine(os.environ["TEST_DATABASE_URL"])
    try:
        async with engine.connect() as conn:
            promoted = await conn.execute(
                text(
                    "UPDATE users SET role = 'admin' WHERE lower(email) = lower(:email)"
                ),
                {"email": email},
            )
            if promoted.rowcount != 1:
                raise RuntimeError(
                    f"could not promote {email!r} to admin: no such account"
                )
            await conn.execute(
                text(
                    """
                    INSERT INTO admin_assignments (user_id, admin_role, note)
                    SELECT id, :role, 'granted by the backend test suite'
                    FROM users WHERE lower(email) = lower(:email)
                    ON CONFLICT (user_id) DO UPDATE
                        SET admin_role = EXCLUDED.admin_role,
                            note = EXCLUDED.note
                    """
                ),
                {"role": admin_role, "email": email},
            )
            await conn.commit()
    finally:
        await engine.dispose()


@pytest_asyncio.fixture
async def admin_user(client):
    """An administrator account holding the ``admin`` administrative role.

    ``admin`` rather than ``super_admin`` on purpose: it is the richest
    role that still lacks the super-administrator-only permissions
    (``admins.manage`` and ``system.maintenance``), so a test can reach the
    PERMISSION gate and observe a refusal that names the permission it is
    missing.

    A farmer never gets that far: they are refused at the ROLE gate, which
    says "Admin access required" instead - the account type is what is
    wrong for them, not a grant.
    """
    from app.core.permissions import ADMIN

    body = _register_body(role="farmer")
    reg = await client.post("/auth/register", json=body)
    if reg.status_code == 429:
        pytest.skip("Rate limited on register")
    if reg.status_code != 201:
        pytest.fail(f"could not register the account: {reg.status_code} {reg.text}")
    # Promote BEFORE signing in: the account type and the administrative
    # role are both out of band, and the session must carry the promoted
    # role.
    await _promote_to_admin(body["email"], ADMIN)
    login = await client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    if login.status_code == 429:
        pytest.skip("Rate limited on login")
    if login.status_code != 200:
        pytest.fail(f"could not sign the admin in: {login.status_code} {login.text}")
    data = login.json()
    token = data["access_token"]
    return {
        "email": body["email"],
        "password": body["password"],
        "token": token,
        "name": body["name"],
    }


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


# --- Offline storage fixtures ---------------------------------------------
#
# The image tests run in-process, with no database and no network. They
# need the storage service pointed at a temporary directory and away
# from Supabase, and they share those two settings with every module
# that touches a stored photo.


@pytest.fixture
def upload_dir(tmp_path, monkeypatch):
    """Point the local storage tier at a temporary directory."""
    from app.services import image_storage

    target = tmp_path / "uploads"
    target.mkdir()
    monkeypatch.setattr(image_storage.settings, "upload_dir", str(target))
    return target


@pytest.fixture
def no_supabase(monkeypatch):
    """A deployment with no Supabase storage configured."""
    from app.services import image_storage

    monkeypatch.setattr(image_storage.settings, "supabase_url", "")
    monkeypatch.setattr(image_storage.settings, "supabase_service_key", "")
