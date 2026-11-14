"""Admin endpoint tests.

These tests drive a **running server** and therefore write to whatever database it
is pointed at - see the ``client`` fixture in the root ``conftest.py``. They are
therefore not run as part of the offline permission suite; see
``tests/test_admin_permissions.py`` for the tests that run without a server.

The assertions here are exact status codes. An earlier version of this file
asserted ``res.status_code in (403, 200)``, which passes whether the endpoint
refused the caller or served them - it could not fail for the reason it existed.
A test that cannot fail is worse than no test, because it reads as coverage.

The fail-closed behaviour asserted throughout is deliberate: an account with
``users.role == "admin"`` but no row in ``admin_assignments`` has *no*
administrative permissions at all. Until ``scripts/provision_admin.py`` has been
run, an administrator sees a console that refuses to load. That is intended.
"""

import httpx
import pytest

from conftest import _register_body, auth_headers

ADMIN_ENDPOINTS = [
    "/admin/stats",
    "/admin/health",
    "/admin/attention",
    "/admin/users",
    "/admin/traders",
    "/admin/listings",
    "/admin/trading",
    "/admin/reports",
    "/admin/audit",
    "/admin/settings",
    "/admin/features",
    "/admin/announcements",
    "/admin/staff",
    "/admin/search?q=admin",
]


@pytest.mark.asyncio
@pytest.mark.parametrize("path", ADMIN_ENDPOINTS)
async def test_admin_endpoints_refuse_a_farmer(
    client: httpx.AsyncClient, farmer_user: dict, path: str
):
    """A non-administrator is refused, whatever the endpoint."""
    res = await client.get(path, headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 403, f"{path} returned {res.status_code} for a farmer"


@pytest.mark.asyncio
async def test_admin_endpoints_refuse_an_anonymous_caller(client: httpx.AsyncClient):
    """No credentials means no access, and it is a 401 rather than a 403."""
    for path in ADMIN_ENDPOINTS:
        res = await client.get(path)
        assert res.status_code == 401, (
            f"{path} returned {res.status_code} without a token"
        )


@pytest.mark.asyncio
async def test_admin_reports_the_missing_permission(
    client: httpx.AsyncClient, admin_user: dict
):
    """A refusal states which permission was missing.

    Without this, an operator debugging their own access has nothing to act on,
    and '403' tells them only that something refused them.
    """
    # /admin/staff is guarded by admins.manage, which only super_admin
    # holds. An ordinary administrator therefore meets the PERMISSION gate,
    # and the refusal names the permission - as opposed to the ROLE gate,
    # which a farmer meets and which says "Admin access required" instead,
    # because for them the account type is what is wrong, not a grant.
    res = await client.get("/admin/staff", headers=auth_headers(admin_user["token"]))
    assert res.status_code == 403
    assert "admins.manage" in res.text


@pytest.mark.asyncio
async def test_admin_endpoints_reject_a_forged_token(client: httpx.AsyncClient):
    """A structurally valid but unsigned token must not authenticate."""
    res = await client.get(
        "/admin/stats",
        headers={"Authorization": "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0."},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_admin_endpoints_reject_a_malformed_id(client: httpx.AsyncClient):
    """A non-UUID path parameter is a client error, not a 500."""
    res = await client.get(
        "/admin/users/not-a-uuid", headers=auth_headers("irrelevant")
    )
    # Rejected either as unauthenticated or as an invalid id; what must not
    # happen is an unhandled server error.
    assert res.status_code in (401, 400, 422), f"unexpected status {res.status_code}"


@pytest.mark.asyncio
async def test_audit_export_requires_its_own_permission(
    client: httpx.AsyncClient, farmer_user: dict
):
    """Export is a separate permission from reading, so a separate guard."""
    res = await client.get(
        "/admin/audit/export", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_scraper_health_is_not_a_two_hundred(
    client: httpx.AsyncClient, farmer_user: dict
):
    """This endpoint used to answer 200 with a Forbidden body.

    A caller could not distinguish a refusal from real data by status code. It now
    raises 403 like every other administrative endpoint.
    """
    res = await client.get(
        "/admin/scraper-health", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_registration_body_helper_still_works():
    """Guard the fixture helper itself; every test above depends on it."""
    body = _register_body(role="farmer")
    assert body["role"] == "farmer"
    assert body["password"] == body["confirm_password"]
    assert "@" in body["email"]
