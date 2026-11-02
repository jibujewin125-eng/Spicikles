"""Runtime configuration reads for request paths.

Every function here answers the question "what is this setting right now?" for
code that runs on a normal request (signing in, creating a bid, publishing a
listing). Each one:

* reads from an isolated database session,
* falls back to a safe default if the value is missing or unreadable,
* and never raises.

Isolation is not incidental. If the configuration tables have not been created
yet — the administrative migration has not been applied, or the database is
briefly unavailable — a failed statement inside the caller's own session would
abort the caller's transaction and take the whole request down with it. A
separate session can be abandoned without side effects, which is what lets the
application keep working on a database that predates this feature.
"""

from __future__ import annotations

import logging
from typing import Any

from app.core.config import settings
from app.core.database import async_session_factory
from app.services import admin_settings

logger = logging.getLogger(__name__)

# Bounds enforced again on read, so a value that somehow bypassed validation
# cannot be used to configure something nonsensical.
_MIN_TOKEN_MINUTES = 5
_MAX_TOKEN_MINUTES = 1440
_MIN_BID_DAYS = 1
_MAX_BID_DAYS = 365


async def _read(key: str, default: Any) -> Any:
    try:
        async with async_session_factory() as session:
            return await admin_settings.get_setting(session, key, default)
    except Exception:
        logger.debug(
            "Runtime setting %r unavailable; using default.", key, exc_info=True
        )
        return default


async def _read_flag(key: str, default: bool) -> bool:
    try:
        async with async_session_factory() as session:
            return await admin_settings.is_enabled(session, key, default)
    except Exception:
        logger.debug("Feature flag %r unavailable; using default.", key, exc_info=True)
        return default


async def flag_enabled(key: str, default: bool = True) -> bool:
    """Read any feature flag by key.

    Defaults to enabled when the flag is missing or the table cannot be read, so a
    database problem degrades into the platform behaving as it did before flags
    existed rather than switching working features off.
    """
    return bool(await _read_flag(key, default))


async def access_token_lifetime_minutes() -> int:
    """Access-token lifetime in minutes.

    Read at sign-in so an administrator's change applies to newly issued tokens.
    Tokens already in circulation keep their original expiry, which is the only
    behaviour that cannot silently invalidate a user mid-session.
    """
    value = await _read(
        admin_settings.SECURITY_SESSION_IDLE_TIMEOUT_MINUTES,
        settings.access_token_expire_minutes,
    )
    if not isinstance(value, int) or isinstance(value, bool):
        return settings.access_token_expire_minutes
    if not (_MIN_TOKEN_MINUTES <= value <= _MAX_TOKEN_MINUTES):
        return settings.access_token_expire_minutes
    return value


async def bid_max_active_days() -> int:
    """Longest period a trader bid may stay active."""
    value = await _read(admin_settings.MARKETPLACE_BID_MAX_ACTIVE_DAYS, 30)
    if not isinstance(value, int) or isinstance(value, bool):
        return 30
    if not (_MIN_BID_DAYS <= value <= _MAX_BID_DAYS):
        return 30
    return value


async def bid_default_active_days() -> int:
    """Default active period for a new bid, never exceeding the maximum."""
    return min(7, await bid_max_active_days())


async def verification_auto_approve() -> bool:
    """Whether a newly registered trader is verified automatically.

    Intended for demonstrations and test environments. When it is off — the
    default — a trader must be reviewed before they can publish a bid.
    """
    return bool(await _read_flag(admin_settings.VERIFICATION_AUTO_APPROVE, False))


async def trader_discovery_enabled() -> bool:
    """F-04/F-23: gate for the trader discovery map surface."""
    return bool(await _read_flag(admin_settings.FLAG_TRADER_DISCOVERY_MAP, True))


async def trader_marketplace_enabled() -> bool:
    """F-23: marketplace listings gate (defaults on; admin can withdraw)."""
    return bool(await _read_flag("trader_marketplace", True))


async def announcement_banner_enabled() -> bool:
    """F-23: announcement banner gate."""
    return bool(await _read_flag("announcement_banner", True))


async def profit_analyser_enabled() -> bool:
    """F-23: profit analyser gate."""
    return bool(await _read_flag(admin_settings.FLAG_FARMER_PROFIT_ANALYSER, True))


async def public_settings() -> dict[str, Any]:
    """Settings that are safe to expose to an unauthenticated client.

    Only values explicitly marked ``is_public`` are returned, and the list is
    read from the database rather than hardcoded so a new public setting does not
    require a code change to become visible.
    """
    import app.core.database as database

    try:
        from sqlalchemy import select

        async with database.async_session_factory() as session:
            from app.models import PlatformSetting

            result = await session.execute(
                select(PlatformSetting).where(PlatformSetting.is_public.is_(True))
            )
            return {row.key: row.value for row in result.scalars().all()}
    except Exception:
        logger.debug("Public settings unavailable; using defaults.", exc_info=True)
        return {
            admin_settings.PLATFORM_DISPLAY_NAME: "Spicikles",
            admin_settings.PLATFORM_SUPPORT_EMAIL: "hello@spicikles.com",
        }
