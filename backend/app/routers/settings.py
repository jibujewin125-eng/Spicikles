import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import verify_password
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import (
    ActiveSession,
    PrivacySettings,
    TotpBackupCode,
    User,
    UserSettings,
)
from app.schemas import (
    AccountDeactivationRequest,
    AccountDeletionRequest,
    PrivacySettingsUpdate,
    TwoFactorSetupResponse,
    TwoFactorVerifyRequest,
    UserSettingsUpdate,
)
from app.services.totp_service import (
    generate_backup_codes,
    generate_secret,
    get_qr_uri,
    hash_code,
    verify_backup_code,
    verify_code,
)

router = APIRouter(prefix="/settings", tags=["settings"])


# ── User Settings ──────────────────────────────────────────


@router.get("/user")
async def get_user_settings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserSettings).where(UserSettings.user_id == current_user.id)
    )
    settings_row = result.scalar_one_or_none()
    if not settings_row:
        settings_row = UserSettings(user_id=current_user.id)
        db.add(settings_row)
        await db.commit()
        await db.refresh(settings_row)
    return {
        "preferred_commodities": settings_row.preferred_commodities or [],
        "preferred_unit": settings_row.preferred_unit,
        "preferred_payment_method": settings_row.preferred_payment_method,
        "preferred_delivery_method": settings_row.preferred_delivery_method,
        "preferred_buying_area": settings_row.preferred_buying_area,
        "preferred_quantity_range": settings_row.preferred_quantity_range,
        "preferred_quality_grade": settings_row.preferred_quality_grade,
        "theme": settings_row.theme,
        "language": settings_row.language,
        "currency": settings_row.currency,
    }


@router.patch("/user")
async def update_user_settings(
    body: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserSettings).where(UserSettings.user_id == current_user.id)
    )
    settings_row = result.scalar_one_or_none()
    if not settings_row:
        settings_row = UserSettings(user_id=current_user.id)
        db.add(settings_row)
        await db.flush()

    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(settings_row, field, value)
    settings_row.updated_at = datetime.now(UTC)
    await db.commit()
    return {"updated": True}


# ── Privacy Settings ───────────────────────────────────────


@router.get("/privacy")
async def get_privacy_settings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(PrivacySettings).where(PrivacySettings.user_id == current_user.id)
    )
    row = result.scalar_one_or_none()
    if not row:
        row = PrivacySettings(user_id=current_user.id)
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return {
        "profile_discoverable": row.profile_discoverable,
        "show_approximate_location": row.show_approximate_location,
        "contact_permissions": row.contact_permissions,
    }


@router.patch("/privacy")
async def update_privacy_settings(
    body: PrivacySettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(PrivacySettings).where(PrivacySettings.user_id == current_user.id)
    )
    row = result.scalar_one_or_none()
    if not row:
        row = PrivacySettings(user_id=current_user.id)
        db.add(row)
        await db.flush()

    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(row, field, value)
    row.updated_at = datetime.now(UTC)
    await db.commit()
    return {"updated": True}


# ── Active Sessions ────────────────────────────────────────


@router.get("/sessions")
async def list_sessions(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.core.auth import decode_token

    result = await db.execute(
        select(ActiveSession)
        .where(ActiveSession.user_id == current_user.id, ActiveSession.revoked == False)  # noqa: E712
        .order_by(ActiveSession.last_active.desc())
    )
    sessions = result.scalars().all()
    # F-07: identify the current session by its refresh-token jti, not by IP
    # (which is wrong behind NAT/proxies).
    current_jti: str | None = None
    try:
        rt = request.cookies.get("refresh_token")
        if rt:
            current_jti = decode_token(rt).get("jti")
    except Exception:  # noqa: BLE001 — untrusted cookie: heterogeneous JWT
        # errors (signature/expiry/malformed) all mean "unusable session",
        # mapped to None deliberately.
        current_jti = None
    return [
        {
            "id": str(s.id),
            "device_info": s.device_info,
            "ip_address": s.ip_address,
            "created_at": s.created_at.isoformat(),
            "last_active": s.last_active.isoformat(),
            "is_current": bool(current_jti and s.jti == current_jti),
        }
        for s in sessions
    ]


@router.delete("/sessions/{session_id}")
async def revoke_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        sid = uuid.UUID(session_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid session ID") from exc

    result = await db.execute(
        select(ActiveSession).where(
            ActiveSession.id == sid, ActiveSession.user_id == current_user.id
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    await db.delete(session)
    await db.commit()
    return {"deleted": True}


@router.post("/sessions/revoke-all")
async def revoke_all_sessions(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.core.auth import decode_token
    from app.services.session_service import bump_token_version

    # F-07: revoke every session except the one presenting this request
    # (identified by jti), bump the token epoch so all other JWTs die, and
    # return the real count.
    keep_jti: str | None = None
    try:
        rt = request.cookies.get("refresh_token")
        if rt:
            keep_jti = decode_token(rt).get("jti")
    except Exception:  # noqa: BLE001 — untrusted cookie: heterogeneous JWT
        # errors (signature/expiry/malformed) all mean "unusable session",
        # mapped to None deliberately.
        keep_jti = None

    q = select(ActiveSession).where(
        ActiveSession.user_id == current_user.id,
        ActiveSession.revoked == False,  # noqa: E712
    )
    if keep_jti:
        q = q.where(ActiveSession.jti != keep_jti)
    rows = (await db.execute(q)).scalars().all()
    for s in rows:
        s.revoked = True
    bump_token_version(current_user)
    await db.commit()
    return {"revoked": len(rows)}


# ── 2FA ────────────────────────────────────────────────────


@router.post("/2fa/setup", response_model=TwoFactorSetupResponse)
async def setup_2fa(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.two_factor_enabled:
        raise HTTPException(status_code=400, detail="2FA is already enabled")

    secret = generate_secret()
    qr_uri = get_qr_uri(secret, current_user.email)
    codes = generate_backup_codes()

    current_user.two_factor_secret = secret
    for code in codes:
        db.add(TotpBackupCode(user_id=current_user.id, code_hash=hash_code(code)))
    await db.commit()

    return TwoFactorSetupResponse(secret=secret, qr_uri=qr_uri, backup_codes=codes)


@router.post("/2fa/verify")
async def verify_2fa(
    body: TwoFactorVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.two_factor_enabled:
        raise HTTPException(status_code=400, detail="2FA is already enabled")
    if not current_user.two_factor_secret:
        raise HTTPException(status_code=400, detail="Run /settings/2fa/setup first")

    result = await db.execute(select(User).where(User.id == current_user.id))
    user = result.scalar_one()

    code = body.code.strip()
    code_valid = False

    if len(code) == 6 and code.isdigit():
        code_valid = verify_code(user.two_factor_secret, code)
    elif len(code) == 8:
        backup_result = await db.execute(
            select(TotpBackupCode).where(
                TotpBackupCode.user_id == current_user.id,
                TotpBackupCode.used.is_(False),
            )
        )
        for bc in backup_result.scalars().all():
            if verify_backup_code(code, bc.code_hash):
                bc.used = True
                code_valid = True
                break

    if not code_valid:
        raise HTTPException(status_code=400, detail="Invalid 2FA code")

    user.two_factor_enabled = True
    # Enabling a second factor changes the authentication contract:
    # invalidate sessions minted before it existed.
    from app.services.session_service import (
        bump_token_version,
        revoke_all_user_sessions,
    )

    bump_token_version(user)
    await revoke_all_user_sessions(db, user.id)
    await db.commit()
    return {"enabled": True}


@router.post("/2fa/disable")
async def disable_2fa(
    body: TwoFactorVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.services.session_service import (
        bump_token_version,
        revoke_all_user_sessions,
    )

    if not current_user.two_factor_enabled:
        raise HTTPException(status_code=400, detail="2FA is not enabled")

    if not current_user.two_factor_secret:
        raise HTTPException(status_code=400, detail="2FA secret not found")

    if not verify_code(current_user.two_factor_secret, body.code):
        raise HTTPException(status_code=400, detail="Invalid 2FA code")

    current_user.two_factor_enabled = False
    current_user.two_factor_secret = None
    await db.execute(
        delete(TotpBackupCode).where(TotpBackupCode.user_id == current_user.id)
    )
    # F-02: 2FA changes invalidate prior sessions.
    bump_token_version(current_user)
    await revoke_all_user_sessions(db, current_user.id)
    await db.commit()
    return {"disabled": True}


# ── Account Management ─────────────────────────────────────


@router.post("/account/deactivate")
async def deactivate_account(
    body: AccountDeactivationRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.services.session_service import (
        bump_token_version,
        revoke_all_user_sessions,
    )

    if not verify_password(body.password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Invalid password")

    current_user.is_active = False
    bump_token_version(current_user)
    await revoke_all_user_sessions(db, current_user.id)
    await db.commit()
    return {"deactivated": True}


@router.post("/account/delete")
async def delete_account(
    body: AccountDeletionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.models import Trader, TraderBid
    from app.services.session_service import (
        bump_token_version,
        revoke_all_user_sessions,
    )

    if body.confirmation != "DELETE":
        raise HTTPException(status_code=400, detail="Type DELETE to confirm")
    if not verify_password(body.password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Invalid password")

    # F-06: full scrub + deletion marker. PII is nulled, precise location is
    # cleared, live bids are expired, 2FA secrets and backup codes are purged,
    # and the token epoch is bumped so every issued JWT dies immediately.
    now = datetime.now(UTC)
    current_user.is_active = False
    current_user.deleted_at = now
    current_user.email = f"deleted_{current_user.id}@deleted.local"
    current_user.name = None
    current_user.avatar_url = None
    current_user.password_hash = hash_code(str(current_user.id))
    current_user.two_factor_enabled = False
    current_user.two_factor_secret = None
    bump_token_version(current_user)
    await db.execute(
        delete(TotpBackupCode).where(TotpBackupCode.user_id == current_user.id)
    )
    await revoke_all_user_sessions(db, current_user.id)

    trader_result = await db.execute(
        select(Trader).where(Trader.user_id == current_user.id)
    )
    trader = trader_result.scalar_one_or_none()
    if trader:
        trader.store_name = "Deleted account"
        trader.zone = None
        trader.address = None
        trader.location = None
        trader.verified = False
        trader.verification_status = "rejected"
        # Expire all live bids so they disappear from every read path.
        await db.execute(
            TraderBid.__table__.update()
            .where(TraderBid.trader_id == trader.id)
            .values(active_until=now)
        )
    await db.commit()
    return {"deleted": True}
