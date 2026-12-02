"""Administrative roles and permissions.

This module is the single source of truth for what an administrative role may
do. It is deliberately code rather than a database table: the mapping is small,
changes with the application's behaviour, and belongs in review alongside the
endpoints it protects. Role *assignment* lives in the ``admin_assignments``
table; role *capability* lives here.

Two rules govern every entry:

* A permission must correspond to a backend endpoint that actually enforces it.
  Adding a permission that no endpoint checks would be a decoration.
* ``users.role`` ('farmer' | 'trader' | 'admin') remains the account type. These
  administrative roles are an additional, orthogonal grant, so an account that
  is administratively a ``support_officer`` still has ``users.role == 'admin'``
  for the purposes of the existing route guards.

The frontend mirrors this table for navigation gating only. Hiding a control is
not authorization: every endpoint re-checks the permission server side.
"""

from __future__ import annotations

# --------------------------------------------------------------------------
# Permission constants
# --------------------------------------------------------------------------

USERS_READ = "users.read"
USERS_UPDATE = "users.update"
USERS_SUSPEND = "users.suspend"
USERS_RESTORE = "users.restore"
USERS_EXPORT = "users.export"

TRADERS_READ = "traders.read"
TRADERS_VERIFY = "traders.verify"
TRADERS_UPDATE = "traders.update"

LISTINGS_READ = "listings.read"
LISTINGS_MODERATE = "listings.moderate"

TRADING_READ = "trading.read"
TRADING_MANAGE = "trading.manage"

REPORTS_READ = "reports.read"
REPORTS_MANAGE = "reports.manage"
REPORTS_EXPORT = "reports.export"

SETTINGS_READ = "settings.read"
SETTINGS_UPDATE = "settings.update"
FEATURES_READ = "features.read"
FEATURES_UPDATE = "features.update"

ADMINS_MANAGE = "admins.manage"
AUDIT_READ = "audit.read"
ANALYTICS_READ = "analytics.read"
ANNOUNCEMENTS_SEND = "announcements.send"
HEALTH_READ = "health.read"
SYSTEM_MAINTENANCE = "system.maintenance"
NOTIFICATIONS_MANAGE = "notifications.manage"
MESSAGES_READ = "messages.read"
SUPPORT_READ = "support.read"
SUPPORT_MANAGE = "support.manage"

# App review & rating (feedback on the application experience itself). Full
# results are administrative; users only ever see their own submission.
REVIEWS_READ = "reviews.read"

ALL_PERMISSIONS: frozenset[str] = frozenset(
    {
        USERS_READ,
        USERS_UPDATE,
        USERS_SUSPEND,
        USERS_RESTORE,
        USERS_EXPORT,
        TRADERS_READ,
        TRADERS_VERIFY,
        TRADERS_UPDATE,
        LISTINGS_READ,
        LISTINGS_MODERATE,
        TRADING_READ,
        TRADING_MANAGE,
        REPORTS_READ,
        REPORTS_MANAGE,
        REPORTS_EXPORT,
        SETTINGS_READ,
        SETTINGS_UPDATE,
        FEATURES_READ,
        FEATURES_UPDATE,
        ADMINS_MANAGE,
        AUDIT_READ,
        ANALYTICS_READ,
        ANNOUNCEMENTS_SEND,
        HEALTH_READ,
        SYSTEM_MAINTENANCE,
        NOTIFICATIONS_MANAGE,
        MESSAGES_READ,
        SUPPORT_READ,
        SUPPORT_MANAGE,
        REVIEWS_READ,
    }
)

# --------------------------------------------------------------------------
# Administrative roles
# --------------------------------------------------------------------------

SUPER_ADMIN = "super_admin"
ADMIN = "admin"
VERIFICATION_OFFICER = "verification_officer"
MARKETPLACE_OPS = "marketplace_ops"
SUPPORT_OFFICER = "support_officer"
ANALYST = "analyst"

ADMIN_ROLE_LABELS: dict[str, str] = {
    SUPER_ADMIN: "Super Administrator",
    ADMIN: "Administrator",
    VERIFICATION_OFFICER: "Verification & Trust Officer",
    MARKETPLACE_OPS: "Marketplace Operations",
    SUPPORT_OFFICER: "Support Officer",
    ANALYST: "Analyst (read-only)",
}

# A read-only baseline shared by every administrative role. Even the analyst
# needs to see the objects it is auditing; nothing here permits a change.
_READ_BASELINE: frozenset[str] = frozenset(
    {
        USERS_READ,
        TRADERS_READ,
        LISTINGS_READ,
        TRADING_READ,
        REPORTS_READ,
        ANALYTICS_READ,
        HEALTH_READ,
        MESSAGES_READ,
    }
)

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    # Full authority, including emergency procedures and staff management.
    SUPER_ADMIN: ALL_PERMISSIONS,
    # Routine platform operations. Notably NOT admins.manage and NOT
    # system.maintenance: an ordinary administrator cannot promote anyone or
    # trigger emergency controls.
    ADMIN: frozenset(
        {
            *_READ_BASELINE,
            USERS_UPDATE,
            USERS_SUSPEND,
            USERS_RESTORE,
            USERS_EXPORT,
            TRADERS_VERIFY,
            TRADERS_UPDATE,
            LISTINGS_MODERATE,
            TRADING_MANAGE,
            REPORTS_MANAGE,
            REPORTS_EXPORT,
            SETTINGS_READ,
            SETTINGS_UPDATE,
            FEATURES_READ,
            AUDIT_READ,
            ANNOUNCEMENTS_SEND,
            NOTIFICATIONS_MANAGE,
            REVIEWS_READ,
        }
    ),
    # Reviews trader verification and investigates verification-related reports.
    VERIFICATION_OFFICER: frozenset(
        {
            *_READ_BASELINE,
            TRADERS_VERIFY,
            TRADERS_UPDATE,
            REPORTS_MANAGE,
        }
    ),
    # Reviews listings and trading activity, handles disputes.
    MARKETPLACE_OPS: frozenset(
        {
            *_READ_BASELINE,
            LISTINGS_MODERATE,
            TRADING_MANAGE,
            REPORTS_MANAGE,
        }
    ),
    # Authorised, limited user support. No exports, no moderation, no settings,
    # no security surface.
    SUPPORT_OFFICER: frozenset(
        {
            USERS_READ,
            TRADERS_READ,
            REPORTS_READ,
            REPORTS_MANAGE,
            SUPPORT_READ,
            SUPPORT_MANAGE,
            MESSAGES_READ,
            REVIEWS_READ,
        }
    ),
    # Read-only auditor. Can read the audit trail and export reports, and can
    # change nothing at all.
    ANALYST: frozenset(
        {
            *_READ_BASELINE,
            AUDIT_READ,
            REPORTS_EXPORT,
            SETTINGS_READ,
            FEATURES_READ,
            REVIEWS_READ,
        }
    ),
}

# Capabilities reserved to the super administrator. Used by the seed/provisioning
# path and by tests that assert lower roles cannot reach them.
SUPER_ADMIN_ONLY: frozenset[str] = frozenset(
    {
        ADMINS_MANAGE,
        SYSTEM_MAINTENANCE,
    }
)


def permissions_for_role(admin_role: str | None) -> frozenset[str]:
    """Return the permission set for an administrative role.

    Unknown or missing roles get an empty set, so a corrupt or removed
    assignment degrades to no access rather than to full access.
    """
    if not admin_role:
        return frozenset()
    return ROLE_PERMISSIONS.get(admin_role, frozenset())


def has_permission(admin_role: str | None, permission: str) -> bool:
    return permission in permissions_for_role(admin_role)


def is_valid_permission(permission: str) -> bool:
    return permission in ALL_PERMISSIONS


def is_valid_admin_role(role: str) -> bool:
    return role in ROLE_PERMISSIONS
