import asyncio
import logging
import secrets as _secrets
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from pydantic import BaseModel
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limiter import check_cooldown, check_rate_limit
from app.core.request_limits import check_request_limit
from app.models import (
    PasswordResetToken,
    RecoveryRequest,
    TotpBackupCode,
    Trader,
    User,
)
from app.schemas import (
    ChangeUsernameRequest,
    ForgotPasswordRequest,
    LoginRequest,
    PasswordChangeRequest,
    RecoveryRequestSchema,
    RecoveryVerifyRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    TwoFactorLoginRequest,
)
from app.services import runtime_config
from app.services.password_reset_service import (
    build_reset_url,
    generate_reset_token,
    hash_reset_token,
)
from app.services.resend_email_service import get_resend_email_sender


class RoleUpdateRequest(BaseModel):
    role: str


logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

# One generic answer for every address, registered or not. The wording is a
# contract: the frontend and the tests both depend on it being identical.
FORGOT_PASSWORD_MESSAGE = (
    "We've received your request. If an account exists with this email address, "
    "you'll receive a password reset link shortly."
)

# Fixed windows, in seconds. Separate keys for source IP and account keep both
# spray-from-one-host and spray-at-one-inbox bounded.
REQUEST_WINDOW_SECONDS = 3600
RESET_WINDOW_SECONDS = 900

# A real cost-12 hash, generated once at import. The previous hard-coded
# string was too short to be a bcrypt hash, so checkpw raised immediately and
# the "timing equalisation" path did no work at all — an account oracle.
_DUMMY_HASH = hash_password("dummy-password-for-timing")


def _assert_account_usable(user: User) -> None:
    """Refuse sign-in for a deactivated, deleted or suspended account.

    A suspension that has an expiry in the past is treated as elapsed, so a
    timed suspension lifts on its own rather than needing an administrator.
    Both states are reversible; neither deletes anything.
    """
    if user.deleted_at is not None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "This account has been deactivated.",
                "code": "ACCOUNT_DISABLED",
            },
        )

    if user.suspended_at is not None:
        until = user.suspension_expires_at
        if until is not None and until.tzinfo is None:
            until = until.replace(tzinfo=UTC)
        if until is None or until > datetime.now(UTC):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": "This account is suspended.",
                    "code": "ACCOUNT_SUSPENDED",
                    "reason": user.suspension_reason,
                    "suspended_until": until.isoformat() if until else None,
                },
            )


def set_auth_cookies(response: Response, access_token: str, refresh_token: str):
    """Set HttpOnly auth cookies (F-03/F-24).

    The browser must apply these directly. Frontend JavaScript MUST NOT
    rewrite ``access_token``/``refresh_token`` via ``document.cookie`` —
    doing so replaces the HttpOnly record with a script-readable one.
    ``Secure`` is always on: browsers treat ``http://localhost`` as a
    trustworthy origin, so local dev keeps working while any non-local
    plaintext deployment cannot leak the refresh cookie (F-24).
    """
    cookie_options = {
        "httponly": True,
        "secure": True,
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
async def register(
    body: RegisterRequest, request: Request, db: AsyncSession = Depends(get_db)
):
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
        # Whether a new trader starts verified is a platform setting. It is off
        # by default, so the normal path is a review queue; switching it on is
        # intended for demonstrations and test environments.
        auto_approve = await runtime_config.verification_auto_approve()
        trader = Trader(
            user_id=user.id,
            store_name=body.name or "",
            verified=auto_approve,
            verification_status="approved" if auto_approve else "pending",
            verified_at=datetime.now(UTC) if auto_approve else None,
        )
        db.add(trader)

    # Welcome and admin-alert jobs are written in the same transaction as the
    # account. A mail outage can never roll back registration.
    from app.services.email.email_queue import enqueue

    await enqueue(
        db,
        channel="email",
        notification_type="welcome",
        payload={
            "recipient": user.email,
            "subject": f"Welcome to {settings.app_name}",
            "template_name": "welcome",
            "context": {
                "user_name": user.name or user.email.split("@")[0],
                "role": user.role,
            },
        },
        idempotency_key=f"welcome:{user.id}",
        user_id=user.id,
    )
    await enqueue(
        db,
        channel="email",
        notification_type="admin_alert",
        payload={
            "recipient": settings.alert_email_to,
            "subject": f"[{settings.app_name}] New user registration",
            "template_name": "admin_alert",
            "context": {
                "alert_type": "new_registration",
                "severity": "informational",
                "details": f"A new {user.role} account was registered.",
            },
        },
        idempotency_key=f"registration-alert:{user.id}",
        user_id=None,
    )

    await db.commit()
    await db.refresh(user)

    return {
        "user_id": str(user.id),
        "role": user.role,
    }


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest,
    response: Response,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    from app.services.session_service import create_session

    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(
        f"login:{body.email}:{client_ip}", max_attempts=5, window_seconds=18000
    )
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()

    # F-30: always run a real bcrypt comparison so unknown-email logins take
    # the same time as wrong-password logins. Any bcrypt failure (corrupt hash
    # or an over-long password) must still be the same generic 401, never a
    # 500 or a distinguishable answer.
    try:
        if user:
            password_valid = verify_password(body.password, user.password_hash)
        else:
            verify_password("dummy-password-for-timing", _DUMMY_HASH)
            password_valid = False
    except Exception as exc:  # noqa: BLE001 — bcrypt 4.x has no stable
        # exception hierarchy for these inputs.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Invalid email or password",
                "code": "INVALID_CREDENTIALS",
            },
        ) from exc

    if not password_valid or user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Invalid email or password",
                "code": "INVALID_CREDENTIALS",
            },
        )

    # Account status is checked before any token is issued. Previously nothing
    # consulted is_active or suspension at sign-in, so a deactivated or
    # suspended account could obtain a fresh token simply by logging in again,
    # and an administrator's suspension would not have held.
    _assert_account_usable(user)

    if user.two_factor_enabled:
        # F-01: pending token carries type=2fa_pending (preserved by
        # create_access_token) and ver so it can never be used as a session.
        temp_token = create_access_token(
            {
                "sub": str(user.id),
                "type": "2fa_pending",
                "ver": user.token_version or 0,
            },
            expires_delta=timedelta(minutes=5),
        )
        return {"access_token": temp_token, "refresh_token": "", "requires_2fa": True}

    token_data = {
        "sub": str(user.id),
        "role": user.role,
        "ver": user.token_version or 0,
    }
    # Lifetime comes from platform settings so an administrator can tighten it
    # without a deploy. Falls back to the configured default.
    lifetime_minutes = await runtime_config.access_token_lifetime_minutes()
    access_token = create_access_token(
        token_data, expires_delta=timedelta(minutes=lifetime_minutes)
    )
    refresh_payload_jti = __import__("uuid").uuid4().hex
    refresh_token = create_refresh_token(
        {
            "sub": str(user.id),
            "ver": user.token_version or 0,
            "jti": refresh_payload_jti,
        }
    )
    await create_session(
        db,
        user_id=user.id,
        jti=refresh_payload_jti,
        refresh_token=refresh_token,
        ip=client_ip,
        device_info=request.headers.get("user-agent", "")[:200],
        user_agent=request.headers.get("user-agent"),
    )
    await db.commit()

    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/forgot-password")
async def forgot_password(
    body: ForgotPasswordRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    send_email=Depends(get_resend_email_sender),
):
    """Start a password reset without revealing whether the email is known.

    The token is generated server-side and only its SHA-256 digest is stored.
    Delivery happens after the response so the observable response time does
    not depend on an external mail API call.
    """
    client_ip = request.client.host if request.client else "unknown"
    email = body.email.strip().lower()
    # Budgets are deliberately generous enough that a few hostile requests
    # cannot lock a real account out of recovery, while still bounding spray.
    await check_request_limit(
        f"forgot-ip:{client_ip}",
        max_attempts=20,
        window_seconds=REQUEST_WINDOW_SECONDS,
    )
    await check_request_limit(
        f"forgot-account:{email}",
        max_attempts=10,
        window_seconds=REQUEST_WINDOW_SECONDS,
    )

    # Case-insensitive lookup: existing rows may have been registered with a
    # mixed-case local part, and login/registration are left unchanged.
    result = await db.execute(select(User).where(func.lower(User.email) == email))
    user = result.scalar_one_or_none()

    if user is not None and user.deleted_at is None:
        raw_token = generate_reset_token()
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_reset_token(raw_token),
                expires_at=datetime.now(UTC)
                + timedelta(minutes=settings.password_reset_ttl_minutes),
            )
        )
        await db.commit()
        try:
            reset_url = build_reset_url(raw_token)
        except (RuntimeError, ValueError):
            # urlparse can raise ValueError for malformed hosts in addition to
            # our own RuntimeError validation. Neither may turn a request into
            # a 500 that differs by account existence. The token row still
            # exists, so a
            # corrected deployment can issue a fresh link to the same user.
            logger.error("FRONTEND_BASE_URL is invalid; reset email suppressed")
        else:
            background_tasks.add_task(send_email, user.email, reset_url)

    return {"message": FORGOT_PASSWORD_MESSAGE}


@router.post("/reset-password")
async def reset_password(
    body: ResetPasswordRequest,
    response: Response,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Consume a reset token once and set a new password atomically."""
    from app.services.session_service import (
        bump_token_version,
        revoke_all_user_sessions,
    )

    client_ip = request.client.host if request.client else "unknown"
    await check_request_limit(
        f"reset-ip:{client_ip}",
        max_attempts=10,
        window_seconds=RESET_WINDOW_SECONDS,
    )

    if body.new_password != body.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Passwords do not match", "code": "PASSWORD_MISMATCH"},
        )

    token_hash = hash_reset_token(body.token.strip())
    await check_request_limit(
        f"reset-token:{token_hash[:16]}",
        max_attempts=5,
        window_seconds=RESET_WINDOW_SECONDS,
    )

    now = datetime.now(UTC)
    invalid = HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail={
            "detail": "This reset link is invalid or has expired.",
            "code": "INVALID_OR_EXPIRED_TOKEN",
        },
    )

    # Lock the token row: a concurrent second request waits here and then sees
    # the committed used_at, so it cannot pass the conditions below.
    token_result = await db.execute(
        select(PasswordResetToken)
        .where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    token_row = token_result.scalar_one_or_none()
    if token_row is None:
        raise invalid

    user_result = await db.execute(
        select(User)
        .where(User.id == token_row.user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    user = user_result.scalar_one_or_none()
    if user is None:
        raise invalid

    # bcrypt is CPU-bound; keep it off the event loop so a burst of resets
    # cannot stall health checks and other sessions on a single worker.
    if await asyncio.to_thread(verify_password, body.new_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "New password must be different from the current one",
                "code": "PASSWORD_UNCHANGED",
            },
        )

    # Second guard inside the write itself: even if a lock is lost (e.g. a
    # connection without row locks), only one UPDATE can return a row here.
    consumed = await db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.id == token_row.id,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .values(used_at=now)
        .returning(PasswordResetToken.id)
        # Avoid SQLAlchemy's Python-side session synchronisation: comparing a
        # naive timestamp from a non-PostgreSQL backend with an aware ``now``
        # raises there, and the returned row is all this write needs.
        .execution_options(synchronize_session=False)
    )
    if consumed.scalar_one_or_none() is None:
        raise invalid

    user.password_hash = await asyncio.to_thread(hash_password, body.new_password)
    user.password_changed_at = now
    bump_token_version(user)
    await revoke_all_user_sessions(db, user.id)
    await db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.id != token_row.id,
        )
        .values(used_at=now)
        .execution_options(synchronize_session=False)
    )

    from app.services.email.email_queue import enqueue

    await enqueue(
        db,
        channel="email",
        notification_type="password_changed",
        payload={
            "recipient": user.email,
            "subject": f"Your {settings.app_name} password was reset",
            "template_name": "password_changed",
            "context": {
                "user_name": user.name or user.email.split("@")[0],
                "changed_at": now.isoformat(),
            },
        },
        idempotency_key=f"password-reset-confirm:{token_row.id}",
        user_id=user.id,
    )
    await db.commit()

    # Drop stale HttpOnly cookies as well; token_version already rejects them.
    clear_auth_cookies(response)
    return {"message": "Your password has been reset. You can now sign in."}


@router.post("/login/2fa")
async def login_2fa(
    body: TwoFactorLoginRequest,
    response: Response,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    from app.services.session_service import create_session

    payload = decode_token(body.temp_token)
    if not payload or payload.get("type") != "2fa_pending":
        raise HTTPException(
            status_code=401,
            detail={
                "detail": "Invalid or expired 2FA session",
                "code": "INVALID_2FA_SESSION",
            },
        )

    user_id = payload.get("sub")
    try:
        uid = uuid.UUID(user_id)
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=401,
            detail={"detail": "Invalid 2FA session", "code": "INVALID_2FA_SESSION"},
        ) from exc

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=401,
            detail={"detail": "User not found", "code": "USER_NOT_FOUND"},
        )

    # The second factor must not become a way around a suspension: this path
    # issues a full session, so it checks account status exactly as /login does.
    _assert_account_usable(user)

    if not user.two_factor_enabled or not user.two_factor_secret:
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "2FA is not enabled for this account",
                "code": "2FA_NOT_ENABLED",
            },
        )

    from app.services.totp_service import verify_backup_code, verify_code

    code = body.code.strip()
    code_valid = False

    if len(code) == 6 and code.isdigit():
        code_valid = verify_code(user.two_factor_secret, code)
    elif len(code) == 8:
        backup_result = await db.execute(
            select(TotpBackupCode).where(
                TotpBackupCode.user_id == user.id,
                TotpBackupCode.used.is_(False),
            )
        )
        for bc in backup_result.scalars().all():
            if verify_backup_code(code, bc.code_hash):
                bc.used = True
                code_valid = True
                break

    if not code_valid:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid 2FA code", "code": "INVALID_2FA_CODE"},
        )

    _assert_account_usable(user)

    # F-02: 2FA completion mints versioned tokens and a bound session.
    token_data = {
        "sub": str(user.id),
        "role": user.role,
        "ver": user.token_version or 0,
    }
    access_token = create_access_token(
        token_data,
        expires_delta=timedelta(
            minutes=await runtime_config.access_token_lifetime_minutes()
        ),
    )
    _jti = __import__("uuid").uuid4().hex
    refresh_token = create_refresh_token(
        {"sub": str(user.id), "ver": user.token_version or 0, "jti": _jti}
    )
    await create_session(
        db,
        user_id=user.id,
        jti=_jti,
        refresh_token=refresh_token,
        ip=request.client.host if request.client else "unknown",
        device_info=request.headers.get("user-agent", "")[:200],
        user_agent=request.headers.get("user-agent"),
    )
    await db.commit()

    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/2fa/recovery-request")
async def request_recovery(
    body: RecoveryRequestSchema, db: AsyncSession = Depends(get_db)
):
    check_rate_limit(f"recovery:{body.email}", max_attempts=3, window_seconds=3600)

    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user:
        return {
            "message": "If an account with that email exists, a recovery request has been sent to admin."
        }

    if not user.two_factor_enabled:
        return {
            "message": "If an account with that email exists, a recovery request has been sent to admin."
        }

    from app.services.email_service import send_recovery_request_email

    await send_recovery_request_email(user.email, user.name or user.email.split("@")[0])

    return {
        "message": "If an account with that email exists, a recovery request has been sent to admin."
    }


@router.post("/2fa/recovery-verify")
async def verify_recovery(
    body: RecoveryVerifyRequest,
    response: Response,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    from app.services.session_service import bump_token_version, create_session

    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid recovery code", "code": "INVALID_RECOVERY"},
        )

    recovery_result = await db.execute(
        select(RecoveryRequest).where(
            RecoveryRequest.user_id == user.id,
            RecoveryRequest.used.is_(False),
            RecoveryRequest.expires_at > datetime.now(UTC),
        )
    )
    recovery = recovery_result.scalar_one_or_none()
    if not recovery:
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "Invalid or expired recovery code",
                "code": "INVALID_RECOVERY",
            },
        )
    # Recovery codes are stored hashed; accept legacy plaintext rows once.
    import hashlib

    presented = body.code.strip()
    expected = hashlib.sha256(presented.encode()).hexdigest()
    if not _secrets.compare_digest(
        recovery.recovery_code, expected
    ) and not _secrets.compare_digest(recovery.recovery_code, presented):
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "Invalid or expired recovery code",
                "code": "INVALID_RECOVERY",
            },
        )

    recovery.used = True
    user.two_factor_enabled = False
    user.two_factor_secret = None
    # Recovery replaces the second factor: invalidate all prior sessions.
    bump_token_version(user)
    await db.execute(delete(TotpBackupCode).where(TotpBackupCode.user_id == user.id))

    # Status is re-checked here too: recovering the second factor must not
    # restore access to an account an administrator has suspended.
    _assert_account_usable(user)
    await db.commit()

    token_data = {
        "sub": str(user.id),
        "role": user.role,
        "ver": user.token_version or 0,
    }
    access_token = create_access_token(
        token_data,
        expires_delta=timedelta(
            minutes=await runtime_config.access_token_lifetime_minutes()
        ),
    )
    _jti = __import__("uuid").uuid4().hex
    refresh_token = create_refresh_token(
        {"sub": str(user.id), "ver": user.token_version or 0, "jti": _jti}
    )
    await create_session(
        db,
        user_id=user.id,
        jti=_jti,
        refresh_token=refresh_token,
        ip=request.client.host if request.client else "unknown",
        device_info=request.headers.get("user-agent", "")[:200],
        user_agent=request.headers.get("user-agent"),
    )
    await db.commit()

    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/logout")
async def logout(
    request: Request, response: Response, db: AsyncSession = Depends(get_db)
):
    from app.services.session_service import revoke_session_by_jti

    # F-02/F-07: revoke the presented refresh session server-side so replay
    # after logout fails. Access tokens expire shortly and carry ver.
    try:
        rt = request.cookies.get("refresh_token")
        if rt:
            payload = decode_token(rt)
            jti = payload.get("jti")
            if jti:
                await revoke_session_by_jti(db, jti)
                await db.commit()
    except Exception:  # noqa: BLE001 — logout must always succeed for the user;
        # a failed refresh-revoke is a cleanup miss (residual session row) not
        # a reason to strand the session. Logged for ops visibility.
        logger.warning("Refresh-token revoke during logout failed", exc_info=True)
    clear_auth_cookies(response)
    return {"detail": "Logged out successfully"}


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    request: Request, response: Response, db: AsyncSession = Depends(get_db)
):
    from app.services.session_service import (
        create_session,
        get_session_by_jti,
        hash_refresh_token,
        revoke_session_by_jti,
    )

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
    token_ver = payload.get("ver", 0)
    jti = payload.get("jti")

    if not user_id or token_type != "refresh" or not jti:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Invalid or expired refresh token",
                "code": "INVALID_REFRESH_TOKEN",
            },
        )

    try:
        uid = uuid.UUID(user_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=401, detail={"detail": "Invalid user ID in token"}
        ) from exc

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail={"detail": "User not found"})

    # Without this, refreshing would mint a fresh session for a suspended or
    # deactivated account, so a suspension would lapse as soon as the client
    # silently refreshed — which the frontend does automatically on any 401.
    _assert_account_usable(user)

    try:
        token_ver = int(token_ver)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Invalid or expired refresh token",
                "code": "INVALID_REFRESH_TOKEN",
            },
        ) from exc
    if (user.token_version or 0) != token_ver:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Session has been revoked. Please sign in again.",
                "code": "INVALID_REFRESH_TOKEN",
            },
        )

    # One-time refresh rotation (F-02): the presented session must exist,
    # match the token hash, be unrevoked and unexpired. Reuse of an old
    # token revokes the family by bumping the epoch (theft detection).
    session_row = await get_session_by_jti(db, jti)
    if not session_row or session_row.user_id != user.id or session_row.revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Invalid or expired refresh token",
                "code": "INVALID_REFRESH_TOKEN",
            },
        )
    if session_row.expires_at is not None:
        exp = session_row.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=UTC)
        if exp <= datetime.now(UTC):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "detail": "Invalid or expired refresh token",
                    "code": "INVALID_REFRESH_TOKEN",
                },
            )
    if session_row.refresh_token_hash != hash_refresh_token(refresh_token):
        # Possible theft: kill the whole family.
        from app.services.session_service import (
            bump_token_version,
            revoke_all_user_sessions,
        )

        await revoke_all_user_sessions(db, user.id)
        bump_token_version(user)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Session has been revoked. Please sign in again.",
                "code": "INVALID_REFRESH_TOKEN",
            },
        )

    # Rotate: invalidate the presented refresh token, issue a new pair.
    await revoke_session_by_jti(db, jti)

    token_data = {
        "sub": str(user.id),
        "role": user.role,
        "ver": user.token_version or 0,
    }
    access_token = create_access_token(
        token_data,
        expires_delta=timedelta(
            minutes=await runtime_config.access_token_lifetime_minutes()
        ),
    )
    new_jti = __import__("uuid").uuid4().hex
    new_refresh = create_refresh_token(
        {"sub": str(user.id), "ver": user.token_version or 0, "jti": new_jti}
    )
    await create_session(
        db,
        user_id=user.id,
        jti=new_jti,
        refresh_token=new_refresh,
        ip=request.client.host if request.client else "unknown",
        device_info=request.headers.get("user-agent", "")[:200],
        user_agent=request.headers.get("user-agent"),
    )
    await db.commit()

    # Set new HttpOnly cookies
    set_auth_cookies(response, access_token, new_refresh)

    return TokenResponse(access_token=access_token, refresh_token=new_refresh)


@router.get("/me")
async def get_me(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    # PAYMENT_GATE_REMOVED — tier and tokens_remaining removed from /auth/me response.
    # To reinstate: add "tier": current_user.tier, "tokens_remaining": current_user.tokens_remaining
    #
    # The administrative role and its permission list are included so the console
    # can gate its own navigation. This is a convenience for rendering only: every
    # administrative endpoint re-checks the permission server side, so a client
    # that ignored this list would still be refused.
    from app.core.deps import get_admin_role
    from app.core.permissions import permissions_for_role

    admin_role = await get_admin_role(db, current_user)

    return {
        "id": str(current_user.id),
        "name": current_user.name or current_user.email.split("@")[0],
        "email": current_user.email,
        "role": current_user.role,
        "avatar_url": current_user.avatar_url,
        "created_at": current_user.created_at.isoformat(),
        "admin_role": admin_role,
        "admin_permissions": sorted(permissions_for_role(admin_role)),
        "two_factor_enabled": current_user.two_factor_enabled,
    }


@router.post("/change-password", response_model=dict)
async def change_password(
    body: PasswordChangeRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.services.session_service import (
        bump_token_version,
        revoke_all_user_sessions,
    )

    if body.new_password != body.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "New passwords do not match",
                "code": "PASSWORD_MISMATCH",
            },
        )

    allowed, remaining = check_cooldown(current_user.password_changed_at, hours=24)
    if not allowed:
        hours = remaining // 3600
        minutes = (remaining % 3600) // 60
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": f"Password change cool-off active. Try again in {hours}h {minutes}m",
                "code": "COOLDOWN_ACTIVE",
            },
        )

    if not verify_password(body.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "Current password is incorrect",
                "code": "INVALID_PASSWORD",
            },
        )
    if body.new_password == body.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "New password must be different from the current one",
                "code": "PASSWORD_UNCHANGED",
            },
        )
    current_user.password_hash = hash_password(body.new_password)
    current_user.password_changed_at = datetime.now(UTC)
    # F-02: password change revokes all other sessions. Any reset link that
    # was already emailed must also die with the old password, otherwise it
    # would remain a valid credential-change capability for up to 20 minutes.
    bump_token_version(current_user)
    await revoke_all_user_sessions(db, current_user.id)
    await db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == current_user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=datetime.now(UTC))
        .execution_options(synchronize_session=False)
    )

    from app.services.email.email_queue import enqueue

    changed_at = datetime.now(UTC).isoformat()
    await enqueue(
        db,
        channel="email",
        notification_type="password_changed",
        payload={
            "recipient": current_user.email,
            "subject": f"Your {settings.app_name} password was changed",
            "template_name": "password_changed",
            "context": {
                "user_name": current_user.name or current_user.email.split("@")[0],
                "changed_at": changed_at,
            },
        },
        idempotency_key=f"password-changed:{current_user.id}:{changed_at}",
        user_id=current_user.id,
    )
    await enqueue(
        db,
        channel="email",
        notification_type="security_alert",
        payload={
            "recipient": current_user.email,
            "subject": f"{settings.app_name} account security notice",
            "template_name": "account_security",
            "context": {
                "user_name": current_user.name or current_user.email.split("@")[0],
                "event_type": "Password change",
                "event_time": changed_at,
                "ip_address": request.client.host if request.client else "unknown",
            },
        },
        idempotency_key=f"password-security:{current_user.id}:{changed_at}",
        user_id=current_user.id,
    )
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
            detail={
                "detail": f"Username change cool-off active. Try again in {hours}h {minutes}m",
                "code": "COOLDOWN_ACTIVE",
            },
        )

    current_user.name = body.new_name
    current_user.username_changed_at = datetime.now(UTC)
    await db.commit()
    return {"id": str(current_user.id), "name": current_user.name, "updated": True}


@router.get("/security-status")
async def get_security_status(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from sqlalchemy import func as sqlfunc

    from app.models import ActiveSession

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
        select(sqlfunc.count())
        .select_from(ActiveSession)
        .where(ActiveSession.user_id == current_user.id)
    )

    return {
        "password_cooldown_remaining": password_remaining,
        "username_cooldown_remaining": username_remaining,
        "two_factor_enabled": current_user.two_factor_enabled,
        "active_sessions_count": session_count.scalar() or 0,
        "last_password_change": current_user.password_changed_at.isoformat()
        if current_user.password_changed_at
        else None,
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
            detail={
                "detail": "Invalid role. Must be farmer or trader.",
                "code": "INVALID_ROLE",
            },
        )
    if current_user.role == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "Admin role cannot be changed",
                "code": "ADMIN_ROLE_FIXED",
            },
        )
    if body.role == current_user.role:
        return {"id": str(current_user.id), "role": current_user.role}

    current_user.role = body.role
    await db.commit()
    return {"id": str(current_user.id), "role": current_user.role}
