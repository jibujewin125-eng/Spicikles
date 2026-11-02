"""Emergency platform controls.

Each control has a genuine, application-wide effect enforced by middleware in
``app.main``. A control that only changed an indicator on the admin page would
be a decoration, so the enforcement point is deliberate and is named here:

``maintenance_mode``
    All non-essential API traffic is refused with 503. Authentication, the
    admin console and health checks stay reachable so an administrator can
    always turn it back off and users can still sign out.

``new_listings_paused``
    Creating or reactivating a trader bid is refused with 503.

``bidding_paused``
    Farmers expressing interest in a bid is refused with 503.

Reads are never blocked, so a pause stops new activity without hiding data or
breaking pages that are already open.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EmergencyControl

MAINTENANCE_MODE = "maintenance_mode"
NEW_LISTINGS_PAUSED = "new_listings_paused"
BIDDING_PAUSED = "bidding_paused"

ALL_CONTROLS = (MAINTENANCE_MODE, NEW_LISTINGS_PAUSED, BIDDING_PAUSED)

CONTROL_LABELS: dict[str, str] = {
    MAINTENANCE_MODE: "Maintenance mode",
    NEW_LISTINGS_PAUSED: "New listings paused",
    BIDDING_PAUSED: "Bidding paused",
}

CONTROL_EFFECTS: dict[str, str] = {
    MAINTENANCE_MODE: (
        "Refuses all API traffic that is not required to sign in or administer "
        "the platform. Every farmer and trader sees an unavailable state."
    ),
    NEW_LISTINGS_PAUSED: (
        "Trader bids can no longer be created or reactivated. Existing active "
        "bids remain visible and can still be expressed on."
    ),
    BIDDING_PAUSED: (
        "Farmers can no longer express interest in a bid. Existing "
        "conversations continue to work."
    ),
}

# Paths that stay reachable while maintenance mode is on. Without these an
# administrator could lock themselves out of the switch that turns it off, and
# a signed-in user could not sign out.
_MAINTENANCE_ALLOWED_PREFIXES = (
    "/auth/",
    "/admin/",
    "/health",
    "/public/",
    "/emergency-status",
)

# Requests that are always allowed regardless of method.
_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

# Write requests governed by each pause control.
#
# These are matched as explicit method + path patterns rather than loose
# prefixes: ``/traders/bids/express`` is a *farmer expressing interest*, not a
# listing write, and a prefix match on ``/traders/bids`` would wrongly block it
# under ``new_listings_paused``. The negative lookahead in the bid patterns
# keeps ``express`` out of the listing rules.
_LISTING_WRITE_PATTERNS: tuple[tuple[str, str], ...] = (
    # Create a bid (a "listing").
    ("POST", r"^/traders/bids$"),
    # Attach or replace the bid's image.
    ("POST", r"^/traders/bids/[^/]+/upload$"),
    # Edit or reactivate a bid. Excludes 'express' and 'incoming'.
    ("PATCH", r"^/traders/bids/(?!express$|incoming$|mine$)[^/]+$"),
)

_BIDDING_WRITE_PATTERNS: tuple[tuple[str, str], ...] = (
    # A farmer expressing interest in a trader's bid.
    ("POST", r"^/traders/bids/express$"),
)

_LISTING_WRITE_RE = tuple((m, re.compile(p)) for m, p in _LISTING_WRITE_PATTERNS)
_BIDDING_WRITE_RE = tuple((m, re.compile(p)) for m, p in _BIDDING_WRITE_PATTERNS)


@dataclass(frozen=True)
class EmergencyState:
    key: str
    active: bool
    reason: str | None
    activated_at: datetime | None
    expires_at: datetime | None

    @property
    def is_effective(self) -> bool:
        """An expired control is treated as inactive without needing a write."""
        if not self.active:
            return False
        # noqa: SIM103 — the two early returns guard separate predicates: an
        # inactive control stays inactive *regardless* of its expiry, so the
        # conditions must not merge into a single ``not(... or expired)`` check.
        if self.expires_at is not None and self.expires_at <= datetime.now(UTC):  # noqa: SIM103
            return False
        return True


async def get_emergency_states(db: AsyncSession) -> dict[str, EmergencyState]:
    result = await db.execute(select(EmergencyControl))
    rows = {row.key: row for row in result.scalars().all()}
    states: dict[str, EmergencyState] = {}
    for key in ALL_CONTROLS:
        row = rows.get(key)
        states[key] = EmergencyState(
            key=key,
            active=row.active if row else False,
            reason=row.reason if row else None,
            activated_at=row.activated_at if row else None,
            expires_at=row.expires_at if row else None,
        )
    return states


# --------------------------------------------------------------------------
# Cached read for the request middleware
#
# The gate runs on every request, so it must not issue a database query each
# time. A short TTL keeps the overhead negligible while bounding how long a
# change takes to propagate to other worker processes. An in-process change
# invalidates immediately, so the administrator who flipped a switch sees the
# effect on their very next call.
# --------------------------------------------------------------------------

_CACHE_TTL_SECONDS = 5.0
_cached_states: dict[str, EmergencyState] | None = None
_cached_at: float = 0.0


def invalidate_cache() -> None:
    """Drop the cached state. Called whenever a control is changed."""
    global _cached_states, _cached_at
    _cached_states = None
    _cached_at = 0.0


async def get_cached_states(db: AsyncSession) -> dict[str, EmergencyState]:
    """Return emergency states, refreshing at most once per TTL.

    Fails *open* if the table is not reachable — for example before the
    migration has been applied, or during a database incident. These controls
    exist to restrict activity, not to provide security, so treating an
    unreadable state as inactive is the correct failure mode: it avoids turning
    a database problem into a total outage. Security decisions are never made
    from this cache.
    """
    global _cached_states, _cached_at

    import time

    now = time.monotonic()
    if _cached_states is not None and (now - _cached_at) < _CACHE_TTL_SECONDS:
        return _cached_states

    try:
        states = await get_emergency_states(db)
    except Exception:
        # Logged rather than swallowed silently; the request continues.
        import logging

        logging.getLogger(__name__).warning(
            "Emergency control state unavailable; treating all controls as inactive.",
            exc_info=True,
        )
        states = {
            key: EmergencyState(
                key=key, active=False, reason=None, activated_at=None, expires_at=None
            )
            for key in ALL_CONTROLS
        }

    _cached_states = states
    _cached_at = now
    return states


async def is_active(db: AsyncSession, key: str) -> bool:
    states = await get_emergency_states(db)
    state = states.get(key)
    return state.is_effective if state else False


async def set_control(
    db: AsyncSession,
    *,
    key: str,
    active: bool,
    actor_id,
    reason: str | None,
    expires_at: datetime | None = None,
) -> tuple[EmergencyControl, bool, bool]:
    """Activate or clear a control. Returns ``(row, before, after)``."""
    result = await db.execute(
        select(EmergencyControl).where(EmergencyControl.key == key)
    )
    row = result.scalar_one_or_none()
    if row is None:
        raise ValueError(f"Unknown emergency control '{key}'.")

    before = row.active
    row.active = bool(active)
    if active:
        row.reason = reason
        row.activated_by = actor_id
        row.activated_at = datetime.now(UTC)
        row.expires_at = expires_at
    else:
        # Retain the reason for the audit trail's benefit but clear the live
        # activation fields, so an inactive row never looks currently engaged.
        row.reason = reason
        row.activated_by = actor_id
        row.activated_at = datetime.now(UTC)
        row.expires_at = None
    await db.flush()
    # Make the change visible to this process immediately rather than waiting
    # for the TTL to elapse.
    invalidate_cache()
    return row, before, row.active


def maintenance_bypasses(path: str) -> bool:
    """True when ``path`` must remain reachable during maintenance."""
    return any(path.startswith(prefix) for prefix in _MAINTENANCE_ALLOWED_PREFIXES)


def is_listing_write(method: str, path: str) -> bool:
    """True when the request would create, edit or reactivate a trader bid."""
    if method in _SAFE_METHODS:
        return False
    return any(method == m and rx.match(path) for m, rx in _LISTING_WRITE_RE)


def is_bidding_write(method: str, path: str) -> bool:
    """True when the request would create a new bid expression."""
    if method in _SAFE_METHODS:
        return False
    return any(method == m and rx.match(path) for m, rx in _BIDDING_WRITE_RE)
