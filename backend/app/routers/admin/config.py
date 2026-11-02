"""Platform configuration, feature flags and emergency controls.

Every setting and flag here is read somewhere in the application, so changing
one changes behaviour. A control that only altered an indicator would be a
decoration and is not offered.

Writes are validated, version-checked, and audited with before/after state.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import (
    FEATURES_READ,
    FEATURES_UPDATE,
    HEALTH_READ,
    SETTINGS_READ,
    SETTINGS_UPDATE,
    SYSTEM_MAINTENANCE,
)
from app.routers.admin.common import (
    bad_request,
    conflict,
    not_found,
    require_reason,
    to_iso,
)
from app.services import (
    admin_settings as settings_service,
    audit as audit_service,
    emergency as emergency_service,
)

router = APIRouter(tags=["admin"])


# --------------------------------------------------------------------------
# Platform settings
# --------------------------------------------------------------------------


@router.get("/settings")
async def list_settings(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SETTINGS_READ)),
):
    rows = await settings_service.list_settings(db)
    return {
        "items": [
            {
                "key": row.key,
                "value": row.value,
                "value_type": row.value_type,
                "category": row.category,
                "description": row.description,
                "is_public": row.is_public,
                "version": row.version,
                "updated_at": to_iso(row.updated_at),
                "updated_by": str(row.updated_by) if row.updated_by else None,
            }
            for row in rows
        ]
    }


@router.patch("/settings/{key}")
async def update_setting(
    key: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SETTINGS_UPDATE)),
):
    """Update a setting.

    Accepts ``expected_version`` for optimistic concurrency: if another
    administrator saved first, the write is refused with 409 rather than
    silently overwriting their change.
    """
    if "value" not in body:
        raise bad_request("MISSING_VALUE", "A value is required.")

    expected_version = body.get("expected_version")
    if expected_version is not None:
        try:
            expected_version = int(expected_version)
        except (TypeError, ValueError) as exc:
            raise bad_request(
                "INVALID_VERSION", "expected_version must be a whole number."
            ) from exc

    try:
        row, before, after = await settings_service.set_setting(
            db,
            key=key,
            raw_value=body["value"],
            actor_id=ctx.user.id,
            expected_version=expected_version,
        )
    except settings_service.SettingValidationError as exc:
        raise bad_request("INVALID_SETTING_VALUE", str(exc)) from exc
    except settings_service.StaleSettingError as exc:
        raise conflict("STALE_SETTING", str(exc)) from exc

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_SETTING_UPDATED,
        entity_type="platform_setting",
        entity_id=key,
        reason=body.get("reason") or f"Updated {key}",
        before={"value": before},
        after={"value": after},
        context={"version": row.version},
        request=request,
    )
    await db.commit()

    return {
        "key": row.key,
        "value": row.value,
        "version": row.version,
        "updated_at": to_iso(row.updated_at),
    }


# --------------------------------------------------------------------------
# Feature flags
# --------------------------------------------------------------------------


@router.get("/features")
async def list_features(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(FEATURES_READ)),
):
    rows = await settings_service.list_flags(db)
    return {
        "items": [
            {
                "key": row.key,
                "name": row.name,
                "description": row.description,
                "category": row.category,
                "enabled": row.enabled,
                "updated_at": to_iso(row.updated_at),
                "updated_by": str(row.updated_by) if row.updated_by else None,
            }
            for row in rows
        ]
    }


@router.patch("/features/{key}")
async def update_feature(
    key: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(FEATURES_UPDATE)),
):
    """Enable or disable a feature.

    Disabling one has a real effect, because each flag is consulted where the
    behaviour it governs is enforced.
    """
    if "enabled" not in body:
        raise bad_request("MISSING_ENABLED", "An 'enabled' value is required.")

    try:
        row, before, after = await settings_service.set_flag(
            db,
            key=key,
            enabled=bool(body["enabled"]),
            actor_id=ctx.user.id,
        )
    except settings_service.SettingValidationError as exc:
        raise not_found("UNKNOWN_FEATURE", str(exc)) from exc

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_FEATURE_TOGGLED,
        entity_type="feature_flag",
        entity_id=key,
        reason=body.get("reason") or f"{'Enabled' if after else 'Disabled'} {row.name}",
        before={"enabled": before},
        after={"enabled": after},
        request=request,
    )
    await db.commit()

    return {
        "key": row.key,
        "enabled": row.enabled,
        "updated_at": to_iso(row.updated_at),
    }


# --------------------------------------------------------------------------
# Emergency controls
# --------------------------------------------------------------------------


@router.get("/emergency")
async def list_emergency_controls(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(HEALTH_READ)),
):
    states = await emergency_service.get_emergency_states(db)
    return {
        "items": [
            {
                "key": state.key,
                "label": emergency_service.CONTROL_LABELS[state.key],
                "effect": emergency_service.CONTROL_EFFECTS[state.key],
                "active": state.is_effective,
                "activated_at": to_iso(state.activated_at),
                "expires_at": to_iso(state.expires_at),
                "reason": state.reason,
            }
            for state in states.values()
        ]
    }


@router.post("/emergency/{key}")
async def set_emergency_control(
    key: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SYSTEM_MAINTENANCE)),
):
    """Engage or clear an emergency control.

    Requires a reason, because a platform-wide restriction is reviewed after the
    fact and the operator's intent must be recoverable from the audit trail.
    """
    if key not in emergency_service.ALL_CONTROLS:
        raise not_found(
            "UNKNOWN_CONTROL", "That is not a recognised emergency control."
        )

    if "active" not in body:
        raise bad_request("MISSING_ACTIVE", "An 'active' value is required.")
    active = bool(body["active"])

    # Enabling always needs a reason. Clearing one is an operational action, so a
    # reason is still recorded but not mandated.
    reason = (
        require_reason(body.get("reason"), minimum=5)
        if active
        else ((body.get("reason") or "").strip() or "Control cleared")
    )

    expires_at = None
    if active and body.get("expires_in_minutes") is not None:
        try:
            minutes = int(body["expires_in_minutes"])
        except (TypeError, ValueError) as exc:
            raise bad_request(
                "INVALID_EXPIRY", "expires_in_minutes must be a whole number."
            ) from exc
        if not (1 <= minutes <= 10080):
            raise bad_request(
                "INVALID_EXPIRY", "Expiry must be between 1 minute and 7 days."
            )
        from datetime import timedelta

        expires_at = datetime.now(UTC) + timedelta(minutes=minutes)

    try:
        row, before, after = await emergency_service.set_control(
            db,
            key=key,
            active=active,
            actor_id=ctx.user.id,
            reason=reason,
            expires_at=expires_at,
        )
    except ValueError as exc:
        raise not_found("UNKNOWN_CONTROL", str(exc)) from exc

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=(
            audit_service.ACTION_EMERGENCY_ACTIVATED
            if after
            else audit_service.ACTION_EMERGENCY_DEACTIVATED
        ),
        entity_type="emergency_control",
        entity_id=key,
        reason=reason,
        before={"active": before},
        after={"active": after, "expires_at": to_iso(expires_at)},
        request=request,
    )
    await db.commit()

    return {
        "key": row.key,
        "active": row.active,
        "reason": row.reason,
        "activated_at": to_iso(row.activated_at),
        "expires_at": to_iso(row.expires_at),
    }
