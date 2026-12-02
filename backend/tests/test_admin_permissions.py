"""Permission-matrix tests for the administrative roles.

These tests are deliberately **offline**. The rest of ``tests/`` drives a running
server against the live database (see the ``client`` fixture in the root
``conftest.py``), which is the right way to test endpoints but the wrong way to
test a permission table: the mapping from role to capability is pure data, and it
is the single most security-relevant piece of data in the console. It should be
testable without a network, a database, or a provisioned administrator.

What is asserted here:

* every permission a role holds is a declared permission (catches typos that would
  silently deny access at runtime),
* every reserved capability is held by exactly the super administrator,
* the full role-by-permission matrix, written out explicitly so that widening a
  role is a visible test failure rather than a quiet change,
* the properties that make the scheme safe: fail-closed on an unknown role,
  read-only for the analyst, and no support-officer access to destructive actions,
* an invariant the module itself promises - every declared permission is enforced
  by at least one route. A permission nothing checks would present an operator
  with a control that does nothing, which is worse than having no control.
"""

from __future__ import annotations

import pathlib
import re

import pytest

from app.core.permissions import (
    ADMIN,
    ADMIN_ROLE_LABELS,
    ALL_PERMISSIONS,
    ANALYST,
    MARKETPLACE_OPS,
    ROLE_PERMISSIONS,
    SUPER_ADMIN,
    SUPER_ADMIN_ONLY,
    SUPPORT_OFFICER,
    VERIFICATION_OFFICER,
    has_permission,
    is_valid_admin_role,
    is_valid_permission,
    permissions_for_role,
)

ROLES = [
    SUPER_ADMIN,
    ADMIN,
    VERIFICATION_OFFICER,
    MARKETPLACE_OPS,
    SUPPORT_OFFICER,
    ANALYST,
]

# The expected matrix, written out in full.
#
# This duplicates ROLE_PERMISSIONS deliberately. A hand-maintained table beside a
# derived one is the cheapest possible way to notice that a role gained authority:
# the test fails and the diff shows exactly which cell moved.
EXPECTED_MATRIX: dict[str, set[str]] = {
    SUPER_ADMIN: set(ALL_PERMISSIONS),
    ADMIN: {
        # read baseline
        "users.read",
        "traders.read",
        "listings.read",
        "trading.read",
        "reports.read",
        "analytics.read",
        "health.read",
        "messages.read",
        # people
        "users.update",
        "users.suspend",
        "users.restore",
        "users.export",
        "traders.verify",
        "traders.update",
        # marketplace and support
        "listings.moderate",
        "trading.manage",
        "reports.manage",
        "reports.export",
        # configuration
        "settings.read",
        "settings.update",
        "features.read",
        "audit.read",
        "announcements.send",
        # Added alongside the notification-management work; enforced by the
        # notification routes and granted to administrators only.
        "notifications.manage",
        # App-review feedback surfaced to administrators; enforced by
        # GET /reviews/summary.
        "reviews.read",
    },
    VERIFICATION_OFFICER: {
        "users.read",
        "traders.read",
        "listings.read",
        "trading.read",
        "reports.read",
        "analytics.read",
        "health.read",
        "messages.read",
        "traders.verify",
        "traders.update",
        "reports.manage",
    },
    MARKETPLACE_OPS: {
        "users.read",
        "traders.read",
        "listings.read",
        "trading.read",
        "reports.read",
        "analytics.read",
        "health.read",
        "messages.read",
        "listings.moderate",
        "trading.manage",
        "reports.manage",
    },
    SUPPORT_OFFICER: {
        "users.read",
        "traders.read",
        "reports.read",
        "reports.manage",
        # The support inbox the officer actually works from, and the ability to
        # reply/escalate — enforced by the /admin/support routes.
        "support.read",
        "support.manage",
        "messages.read",
        "reviews.read",
    },
    ANALYST: {
        "users.read",
        "traders.read",
        "listings.read",
        "trading.read",
        "reports.read",
        "analytics.read",
        "health.read",
        "audit.read",
        "messages.read",
        "reports.export",
        "settings.read",
        "features.read",
        "reviews.read",
    },
}

# Permissions that change stored state. The analyst must hold none of them.
#
# Exports are deliberately *not* in this set. Downloading a report reads data and
# writes nothing, and an auditor who cannot export the records they are auditing
# is not much use. What the analyst must never hold is a permission that alters
# the platform.
MUTATING_PERMISSIONS = {
    "users.update",
    "users.suspend",
    "users.restore",
    "traders.verify",
    "traders.update",
    "listings.moderate",
    "trading.manage",
    "reports.manage",
    "settings.update",
    "features.update",
    "admins.manage",
    "announcements.send",
    "system.maintenance",
}

# Observation-only: reads data out of the platform without changing it.
EXPORT_PERMISSIONS = {
    "users.export",
    "reports.export",
}


# --------------------------------------------------------------------------
# Structural invariants
# --------------------------------------------------------------------------


def test_every_role_is_declared_and_labelled():
    assert set(ROLE_PERMISSIONS) == set(ROLES)
    for role in ROLES:
        assert is_valid_admin_role(role), role
        assert role in ADMIN_ROLE_LABELS, f"{role} has no display label"


def test_every_role_permission_is_declared():
    """A permission outside ALL_PERMISSIONS would be denied at runtime silently."""
    for role, permissions in ROLE_PERMISSIONS.items():
        undeclared = permissions - ALL_PERMISSIONS
        assert not undeclared, (
            f"{role} holds undeclared permissions: {sorted(undeclared)}"
        )


def test_every_declared_permission_is_held_by_someone():
    """A permission nobody holds is dead configuration."""
    granted: set[str] = set()
    for permissions in ROLE_PERMISSIONS.values():
        granted |= permissions
    orphans = ALL_PERMISSIONS - granted
    assert not orphans, f"no role holds these permissions: {sorted(orphans)}"


def test_reserved_capabilities_are_super_admin_only():
    """Elevation and emergency controls must not be reachable by any other role."""
    for permission in SUPER_ADMIN_ONLY:
        holders = {role for role in ROLES if has_permission(role, permission)}
        assert holders == {SUPER_ADMIN}, (
            f"{permission} is reserved for the super administrator but held by {sorted(holders)}"
        )


def test_super_admin_holds_everything():
    assert permissions_for_role(SUPER_ADMIN) == ALL_PERMISSIONS


def test_administrator_cannot_elevate_or_trigger_emergency():
    """The most important single negative assertion in the system."""
    assert not has_permission(ADMIN, "admins.manage")
    assert not has_permission(ADMIN, "system.maintenance")


# --------------------------------------------------------------------------
# The matrix itself
# --------------------------------------------------------------------------


@pytest.mark.parametrize("role", ROLES)
def test_role_permissions_match_expected_matrix(role):
    assert set(ROLE_PERMISSIONS[role]) == EXPECTED_MATRIX[role]


@pytest.mark.parametrize("role", ROLES)
def test_no_role_exceeds_the_super_administrator(role):
    assert permissions_for_role(role) <= ALL_PERMISSIONS


def test_analyst_is_read_only():
    """The analyst role must be incapable of changing anything.

    It may still export: pulling records out is a read, and an auditor who cannot
    take the evidence with them cannot audit.
    """
    held = permissions_for_role(ANALYST)
    assert not (held & MUTATING_PERMISSIONS), (
        f"the analyst role holds mutating permissions: {sorted(held & MUTATING_PERMISSIONS)}"
    )
    assert held <= (MUTATING_PERMISSIONS | EXPORT_PERMISSIONS) | {
        permission for permission in ALL_PERMISSIONS if permission.endswith(".read")
    }, "the analyst role holds a permission outside the read and export set"


def test_support_officer_has_no_moderation_or_configuration_authority():
    """Support handles people, not the platform."""
    held = permissions_for_role(SUPPORT_OFFICER)
    forbidden = {
        "listings.moderate",
        "trading.manage",
        "traders.verify",
        "settings.read",
        "settings.update",
        "features.read",
        "features.update",
        "audit.read",
        "users.suspend",
        "users.restore",
        "users.export",
        "analytics.read",
        "admins.manage",
        "system.maintenance",
        "announcements.send",
    }
    assert not (held & forbidden), (
        f"the support officer role holds {sorted(held & forbidden)}"
    )


def test_marketplace_ops_cannot_change_platform_configuration():
    held = permissions_for_role(MARKETPLACE_OPS)
    assert not (
        held
        & {"settings.update", "features.update", "admins.manage", "system.maintenance"}
    )


def test_verification_officer_cannot_suspend_accounts():
    held = permissions_for_role(VERIFICATION_OFFICER)
    assert not (held & {"users.suspend", "users.restore", "users.export"})


# --------------------------------------------------------------------------
# Fail-closed behaviour
# --------------------------------------------------------------------------


@pytest.mark.parametrize("role", [None, "", "not_a_role", "super_admin ", "ADMIN", 0])
def test_unknown_role_grants_nothing(role):
    """A corrupt or removed assignment must degrade to no access, not to full access."""
    assert permissions_for_role(role) == frozenset()
    assert not any(has_permission(role, permission) for permission in ALL_PERMISSIONS)


def test_is_valid_permission_rejects_typos():
    assert is_valid_permission("users.read")
    assert not is_valid_permission("users.writes")
    assert not is_valid_permission("")


def test_has_permission_matches_membership():
    for role in ROLES:
        for permission in ALL_PERMISSIONS:
            assert has_permission(role, permission) is (
                permission in ROLE_PERMISSIONS[role]
            )


# --------------------------------------------------------------------------
# Every permission is enforced by a real route
# --------------------------------------------------------------------------

_APP_ROOT = pathlib.Path(__file__).resolve().parents[1] / "app"


def _permission_constant_names() -> dict[str, str]:
    """Map permission string -> the Python constant name that carries it."""
    source = (_APP_ROOT / "core" / "permissions.py").read_text(encoding="utf-8")
    pairs = re.findall(
        r'^([A-Z][A-Z0-9_]+)\s*=\s*"([a-z][a-z0-9_.]+)"', source, re.MULTILINE
    )
    return {value: name for name, value in pairs}


def test_every_permission_is_enforced_by_at_least_one_route():
    """No decorative permissions.

    Walks the router sources looking for each permission's constant. If a
    permission is declared but never required, the console would offer a control
    backed by nothing - the failure mode this whole system is meant to avoid.
    """
    constants = _permission_constant_names()

    enforced: set[str] = set()
    for route in _APP_ROOT.rglob("*.py"):
        if route.name == "permissions.py":
            continue
        text = route.read_text(encoding="utf-8")
        for permission, constant in constants.items():
            if re.search(rf"require_permission\(\s*{constant}\b", text):
                enforced.add(permission)

    unenforced = ALL_PERMISSIONS - enforced
    assert not unenforced, (
        f"these permissions are declared but enforced by no route: {sorted(unenforced)}"
    )
