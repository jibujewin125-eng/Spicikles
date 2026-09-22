import uuid
import secrets as _secrets
import bcrypt as _bcrypt
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.auth import hash_password, verify_password, create_access_token, create_refresh_token, decode_token
from app.core.deps import get_current_user
from app.core.rate_limiter import check_rate_limit, check_cooldown
from app.models import User, Trader, TotpBackupCode, RecoveryRequest
from pydantic import BaseModel

from app.schemas import (
    RegisterRequest, LoginRequest, TokenResponse, RefreshRequest, UserResponse,
    PasswordChangeRequest, ChangeUsernameRequest,
    TwoFactorLoginRequest, RecoveryRequestSchema, RecoveryVerifyRequest,
)


class RoleUpdateRequest(BaseModel):
    role: str

router = APIRouter(prefix="/auth", tags=["auth"])


def set_auth_cookies(response: Response, access_token: str, refresh_token: str):
    """Set auth cookies. Note: Next.js rewrites don't forward Set-Cookie headers,
    so the frontend also sets these via document.cookie for middleware to read."""
    cookie_options = {
        "httponly": True,
        "secure": not settings.debug,
        "samesite": "lax",
        "max_age": settings.access_token_expire_minutes * 60,
        "path": "/",
    }
    refresh_cookie_options = {
        **cookie_options,
        "max_age": settings.refresh_token_expire_days * 24 * 60 * 60,
    }
    response.set_cookie("access_token", access_token, **cookie_options)
    response.set_cookie("refresh_token", refresh_token, **refresh_cookie_options)


def clear_auth_cookies(response: Response):
    """Clear auth cookies."""
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, request: Request, db: AsyncSession = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"register:{client_ip}", max_attempts=5, window_seconds=18000)

    if body.password != body.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Passwords do not match", "code": "PASSWORD_MISMATCH"},
        )

    existing = await db.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "Email already registered", "code": "EMAIL_TAKEN"},
        )

    user = User(
        email=body.email,
        name=body.name,
        password_hash=hash_password(body.password),
        role=body.role,
        # PAYMENT_GATE_REMOVED — Removed tier="free" and tokens_remaining=2 from User creation
    )
    db.add(user)
    await db.flush()

    if body.role == "trader":
        trader = Trader(user_id=user.id, store_name=body.name or "", verified=False)
        db.add(trader)

    await db.commit()
    await db.refresh(user)

    return {
        "user_id": str(user.id),
        "role": user.role,
    }


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, response: Response, request: Request, db: AsyncSession = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"login:{body.email}:{client_ip}", max_attempts=5, window_seconds=18000)
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()

    try:
        password_valid = verify_password(body.password, user.password_hash) if user else False
    except (ValueError, _bcrypt.exceptions.InvalidHashError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Invalid email or password", "code": "INVALID_CREDENTIALS"},
        )

    if not password_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Invalid email or password", "code": "INVALID_CREDENTIALS"},
        )

    if user.two_factor_enabled:
        temp_token = create_access_token(
            {"sub": str(user.id), "type": "2fa_pending"},
            expires_delta=timedelta(minutes=5),
        )
        return {"access_token": temp_token, "refresh_token": "", "requires_2fa": True}

    token_data = {"sub": str(user.id), "role": user.role}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token({"sub": str(user.id)})

    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/login/2fa")
async def login_2fa(body: TwoFactorLoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    payload = decode_token(body.temp_token)
    if not payload or payload.get("type") != "2fa_pending":
        raise HTTPException(status_code=401, detail={"detail": "Invalid or expired 2FA session", "code": "INVALID_2FA_SESSION"})

    user_id = payload.get("sub")
    try:
        uid = uuid.UUID(user_id)
    except (ValueError, TypeError):
        raise HTTPException(status_code=401, detail={"detail": "Invalid 2FA session", "code": "INVALID_2FA_SESSION"})

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail={"detail": "User not found", "code": "USER_NOT_FOUND"})

    if not user.two_factor_enabled or not user.two_factor_secret:
        raise HTTPException(status_code=400, detail={"detail": "2FA is not enabled for this account", "code": "2FA_NOT_ENABLED"})

    from app.services.totp_service import verify_code, verify_backup_code

    code = body.code.strip()
    code_valid = False

    if len(code) == 6 and code.isdigit():
        code_valid = verify_code(user.two_factor_secret, code)
    elif len(code) == 8:
        backup_result = await db.execute(
            select(TotpBackupCode).where(
                TotpBackupCode.user_id == user.id,
                TotpBackupCode.used == False,
            )
        )
        for bc in backup_result.scalars().all():
            if verify_backup_code(code, bc.code_hash):
                bc.used = True
                code_valid = True
                break

    if not code_valid:
        raise HTTPException(status_code=400, detail={"detail": "Invalid 2FA code", "code": "INVALID_2FA_CODE"})

    token_data = {"sub": str(user.id), "role": user.role}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token({"sub": str(user.id)})

    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/2fa/recovery-request")
async def request_recovery(body: RecoveryRequestSchema, db: AsyncSession = Depends(get_db)):
    check_rate_limit(f"recovery:{body.email}", max_attempts=3, window_seconds=3600)

    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user:
        return {"message": "If an account with that email exists, a recovery request has been sent to admin."}

    if not user.two_factor_enabled:
        return {"message": "If an account with that email exists, a recovery request has been sent to admin."}

    from app.services.email_service import send_recovery_request_email
    await send_recovery_request_email(user.email, user.name or user.email.split("@")[0])

    return {"message": "If an account with that email exists, a recovery request has been sent to admin."}


@router.post("/2fa/recovery-verify")
async def verify_recovery(body: RecoveryVerifyRequest, response: Response, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=400, detail={"detail": "Invalid recovery code", "code": "INVALID_RECOVERY"})

    recovery_result = await db.execute(
        select(RecoveryRequest).where(
            RecoveryRequest.user_id == user.id,
            RecoveryRequest.used == False,
            RecoveryRequest.expires_at > datetime.now(timezone.utc),
        )
    )
    recovery = recovery_result.scalar_one_or_none()
    if not recovery or recovery.recovery_code != body.code.strip():
        raise HTTPException(status_code=400, detail={"detail": "Invalid or expired recovery code", "code": "INVALID_RECOVERY"})

    recovery.used = True
    user.two_factor_enabled = False
    user.two_factor_secret = None
    await db.execute(
        delete(TotpBackupCode).where(TotpBackupCode.user_id == user.id)
    )
    await db.commit()

    token_data = {"sub": str(user.id), "role": user.role}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token({"sub": str(user.id)})

    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/logout")
async def logout(response: Response):
    clear_auth_cookies(response)
    return {"detail": "Logged out successfully"}


@router.post("/refresh", response_model=TokenResponse)
async def refresh(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    # Read refresh token from cookie
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Refresh token not found", "code": "NO_REFRESH_TOKEN"},
        )

    payload = decode_token(refresh_token)
    user_id = payload.get("sub")
    token_type = payload.get("type")

    if not user_id or token_type != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Invalid or expired refresh token", "code": "INVALID_REFRESH_TOKEN"},
        )

    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=401, detail={"detail": "Invalid user ID in token"})

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail={"detail": "User not found"})

    # PAYMENT_GATE_REMOVED — token_version check and increment removed. To reinstate:
    #   token_version = payload.get("version", 0)
    #   if user.token_version != token_version: raise HTTPException(...)
    #   user.token_version += 1

    token_data = {"sub": str(user.id), "role": user.role}
    access_token = create_access_token(token_data)
    new_refresh = create_refresh_token({"sub": str(user.id)})

    # Set new HttpOnly cookies
    set_auth_cookies(response, access_token, new_refresh)

    return TokenResponse(access_token=access_token, refresh_token=new_refresh)


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)):
    # PAYMENT_GATE_REMOVED — tier and tokens_remaining removed from /auth/me response.
    # To reinstate: add "tier": current_user.tier, "tokens_remaining": current_user.tokens_remaining
    return {
        "id": str(current_user.id),
        "name": current_user.name or current_user.email.split("@")[0],
        "email": current_user.email,
        "role": current_user.role,
        "avatar_url": current_user.avatar_url,
        "created_at": current_user.created_at.isoformat(),
    }


@router.post("/change-password", response_model=dict)
async def change_password(
    body: PasswordChangeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if body.new_password != body.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "New passwords do not match", "code": "PASSWORD_MISMATCH"},
        )

    allowed, remaining = check_cooldown(current_user.password_changed_at, hours=24)
    if not allowed:
        hours = remaining // 3600
        minutes = (remaining % 3600) // 60
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"detail": f"Password change cool-off active. Try again in {hours}h {minutes}m", "code": "COOLDOWN_ACTIVE"},
        )

    if not verify_password(body.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Current password is incorrect", "code": "INVALID_PASSWORD"},
        )
    if body.new_password == body.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "New password must be different from the current one", "code": "PASSWORD_UNCHANGED"},
        )
    current_user.password_hash = hash_password(body.new_password)
    current_user.password_changed_at = datetime.now(timezone.utc)
    await db.commit()
    return {"id": str(current_user.id), "updated": True}


@router.post("/change-username", response_model=dict)
async def change_username(
    body: ChangeUsernameRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    allowed, remaining = check_cooldown(current_user.username_changed_at, hours=24)
    if not allowed:
        hours = remaining // 3600
        minutes = (remaining % 3600) // 60
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"detail": f"Username change cool-off active. Try again in {hours}h {minutes}m", "code": "COOLDOWN_ACTIVE"},
        )

    current_user.name = body.new_name
    current_user.username_changed_at = datetime.now(timezone.utc)
    await db.commit()
    return {"id": str(current_user.id), "name": current_user.name, "updated": True}


@router.get("/security-status")
async def get_security_status(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.models import ActiveSession
    from sqlalchemy import func as sqlfunc

    password_remaining = None
    if current_user.password_changed_at:
        allowed, remaining = check_cooldown(current_user.password_changed_at, hours=24)
        if not allowed:
            password_remaining = remaining

    username_remaining = None
    if current_user.username_changed_at:
        allowed, remaining = check_cooldown(current_user.username_changed_at, hours=24)
        if not allowed:
            username_remaining = remaining

    session_count = await db.execute(
        select(sqlfunc.count()).select_from(ActiveSession).where(ActiveSession.user_id == current_user.id)
    )

    return {
        "password_cooldown_remaining": password_remaining,
        "username_cooldown_remaining": username_remaining,
        "two_factor_enabled": current_user.two_factor_enabled,
        "active_sessions_count": session_count.scalar() or 0,
        "last_password_change": current_user.password_changed_at.isoformat() if current_user.password_changed_at else None,
    }


@router.post("/role")
async def update_role(
    body: RoleUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if body.role not in ("farmer", "trader"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid role. Must be farmer or trader.", "code": "INVALID_ROLE"},
        )
    if current_user.role == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Admin role cannot be changed", "code": "ADMIN_ROLE_FIXED"},
        )
    if body.role == current_user.role:
        return {"id": str(current_user.id), "role": current_user.role}

    current_user.role = body.role
    await db.commit()
    return {"id": str(current_user.id), "role": current_user.role}
