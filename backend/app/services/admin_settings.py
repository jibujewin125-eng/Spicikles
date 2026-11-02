"""Runtime platform configuration and feature flags.

Values live in the database so they can be changed without a deploy, and every
write is audited with its before/after state.

Two rules are enforced here rather than trusted to callers:

* A setting declares its type at seed time and incoming values are coerced and
  range-checked against the declaration. A caller cannot store a string where an
  integer is declared, or an out-of-range integer where a bound exists.
* Writes may carry the version the client last saw. If it no longer matches, the
  write is rejected rather than silently overwriting a newer value, so two
  administrators editing the same setting cannot clobber one another.

Every seeded setting is read somewhere in the application, so changing one has a
demonstrable effect. A setting that nothing consults would be a decoration.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FeatureFlag, PlatformSetting

# --------------------------------------------------------------------------
# Setting keys
# --------------------------------------------------------------------------

PLATFORM_DISPLAY_NAME = "platform.display_name"
PLATFORM_SUPPORT_EMAIL = "platform.support_email"
MARKETPLACE_BID_MAX_ACTIVE_DAYS = "marketplace.bid_max_active_days"
VERIFICATION_AUTO_APPROVE = "verification.auto_approve"
SECURITY_SESSION_IDLE_TIMEOUT_MINUTES = "security.session_idle_timeout_minutes"

# --------------------------------------------------------------------------
# Feature flag keys
#
# Only flags that are read by a real code path are declared here. A flag that
# nothing consults would present an administrator with a switch that changes
# nothing, so one is not added until the behaviour it controls exists.
# --------------------------------------------------------------------------

FLAG_TRADER_DISCOVERY_MAP = "trader_discovery_map"
FLAG_FARMER_PROFIT_ANALYSER = "farmer_profit_analyser"

ALL_FLAGS = (
    FLAG_TRADER_DISCOVERY_MAP,
    FLAG_FARMER_PROFIT_ANALYSER,
)

# Bounds for integer settings. A value outside its range is rejected rather than
# clamped, so an administrator is told their input was wrong.
_INT_BOUNDS: dict[str, tuple[int, int]] = {
    MARKETPLACE_BID_MAX_ACTIVE_DAYS: (1, 365),
    SECURITY_SESSION_IDLE_TIMEOUT_MINUTES: (5, 1440),
}


class SettingValidationError(ValueError):
    """Raised when a value does not satisfy its declared type or bounds."""

    def __init__(self, key: str, message: str):
        self.key = key
        super().__init__(message)


class StaleSettingError(RuntimeError):
    """Raised when a write carries a version that is no longer current."""

    def __init__(self, key: str, expected: int, actual: int):
        self.key = key
        self.expected = expected
        self.actual = actual
        super().__init__(
            f"Setting '{key}' was modified by someone else "
            f"(expected version {expected}, current version {actual})."
        )


def _coerce(key: str, value_type: str, raw: Any) -> Any:
    """Validate and normalise an incoming value against its declared type."""
    if value_type == "boolean":
        if isinstance(raw, bool):
            return raw
        if isinstance(raw, str) and raw.lower() in ("true", "false"):
            return raw.lower() == "true"
        raise SettingValidationError(key, f"'{key}' expects true or false.")

    if value_type == "integer":
        if isinstance(raw, bool):
            raise SettingValidationError(key, f"'{key}' expects a whole number.")
        try:
            number = int(raw)
        except (TypeError, ValueError) as exc:
            raise SettingValidationError(
                key, f"'{key}' expects a whole number."
            ) from exc
        bounds = _INT_BOUNDS.get(key)
        if bounds and not (bounds[0] <= number <= bounds[1]):
            raise SettingValidationError(
                key,
                f"'{key}' must be between {bounds[0]} and {bounds[1]}.",
            )
        return number

    if value_type == "string":
        if not isinstance(raw, str):
            raise SettingValidationError(key, f"'{key}' expects text.")
        text = raw.strip()
        if not text:
            raise SettingValidationError(key, f"'{key}' cannot be empty.")
        if len(text) > 500:
            raise SettingValidationError(
                key, f"'{key}' must be 500 characters or fewer."
            )
        return text

    if value_type == "json":
        return raw

    raise SettingValidationError(key, f"'{key}' has an unsupported type.")


async def get_setting(db: AsyncSession, key: str, default: Any = None) -> Any:
    result = await db.execute(select(PlatformSetting).where(PlatformSetting.key == key))
    row = result.scalar_one_or_none()
    return row.value if row else default


async def get_settings_map(
    db: AsyncSession, keys: Iterable[str] | None = None
) -> dict[str, Any]:
    query = select(PlatformSetting)
    if keys is not None:
        query = query.where(PlatformSetting.key.in_(list(keys)))
    result = await db.execute(query)
    return {row.key: row.value for row in result.scalars().all()}


async def list_settings(db: AsyncSession) -> list[PlatformSetting]:
    result = await db.execute(
        select(PlatformSetting).order_by(PlatformSetting.category, PlatformSetting.key)
    )
    return list(result.scalars().all())


async def set_setting(
    db: AsyncSession,
    *,
    key: str,
    raw_value: Any,
    actor_id,
    expected_version: int | None = None,
) -> tuple[PlatformSetting, Any, Any]:
    """Validate and persist a setting.

    Returns ``(row, before, after)`` so the caller can audit the change without
    re-reading the row. Raises ``StaleSettingError`` if ``expected_version`` no
    longer matches.
    """
    result = await db.execute(select(PlatformSetting).where(PlatformSetting.key == key))
    row = result.scalar_one_or_none()
    if row is None:
        raise SettingValidationError(key, f"Unknown setting '{key}'.")

    if expected_version is not None and row.version != expected_version:
        raise StaleSettingError(key, expected_version, row.version)

    before = row.value
    coerced = _coerce(key, row.value_type, raw_value)

    row.value = coerced
    row.version = row.version + 1
    row.updated_by = actor_id
    await db.flush()
    return row, before, coerced


async def is_enabled(db: AsyncSession, key: str, default: bool = False) -> bool:
    """Read a feature flag. An unknown flag returns ``default``."""
    result = await db.execute(select(FeatureFlag).where(FeatureFlag.key == key))
    row = result.scalar_one_or_none()
    return row.enabled if row else default


async def get_flags_map(db: AsyncSession) -> dict[str, bool]:
    result = await db.execute(select(FeatureFlag))
    return {row.key: row.enabled for row in result.scalars().all()}


async def list_flags(db: AsyncSession) -> list[FeatureFlag]:
    result = await db.execute(
        select(FeatureFlag).order_by(FeatureFlag.category, FeatureFlag.key)
    )
    return list(result.scalars().all())


async def set_flag(
    db: AsyncSession,
    *,
    key: str,
    enabled: bool,
    actor_id,
) -> tuple[FeatureFlag, bool, bool]:
    result = await db.execute(select(FeatureFlag).where(FeatureFlag.key == key))
    row = result.scalar_one_or_none()
    if row is None:
        raise SettingValidationError(key, f"Unknown feature flag '{key}'.")

    before = row.enabled
    row.enabled = bool(enabled)
    row.updated_by = actor_id
    await db.flush()
    return row, before, row.enabled
