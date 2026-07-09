import uuid
import bcrypt as _bcrypt
from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.auth import hash_password, verify_password, create_access_token, create_refresh_token, decode_token
from app.core.deps import get_current_user
from app.core.rate_limiter import check_rate_limit
from app.models import User, Trader
from pydantic import BaseModel

from app.schemas import (
    RegisterRequest, LoginRequest, TokenResponse, RefreshRequest, UserResponse,
)


class RoleUpdateRequest(BaseModel):
    role: str

router = APIRouter(prefix="/auth", tags=["auth"])


def set_auth_cookies(response: Response, access_token: str, refresh_token: str):
    """Set HttpOnly, Secure, SameSite=Strict auth cookies."""
    cookie_options = {
        "httponly": True,
        "secure": not settings.debug,  # Secure in production
        "samesite": "strict",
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
    check_rate_limit(f"register:{client_ip}", max_attempts=5, window_seconds=300)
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
        tier="free",
        tokens_remaining=2,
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
        "tier": user.tier,
        "tokens_remaining": user.tokens_remaining,
    }


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, response: Response, request: Request, db: AsyncSession = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"login:{body.email}:{client_ip}", max_attempts=10, window_seconds=300)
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

    token_data = {"sub": str(user.id), "role": user.role, "tier": user.tier, "version": user.token_version}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token({"sub": str(user.id), "version": user.token_version})

    # Set HttpOnly cookies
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
    token_version = payload.get("version", 0)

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

    if user.token_version != token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Token has been revoked. Please log in again.", "code": "TOKEN_REVOKED"},
        )

    # Increment version in memory first — commit only after tokens are created
    user.token_version += 1

    token_data = {"sub": str(user.id), "role": user.role, "tier": user.tier, "version": user.token_version}
    access_token = create_access_token(token_data)
    new_refresh = create_refresh_token({"sub": str(user.id), "version": user.token_version})

    # Commit the version increment now that tokens are created
    await db.commit()

    # Set new HttpOnly cookies
    set_auth_cookies(response, access_token, new_refresh)

    return TokenResponse(access_token=access_token, refresh_token=new_refresh)


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": str(current_user.id),
        "name": current_user.name or current_user.email.split("@")[0],
        "email": current_user.email,
        "role": current_user.role,
        "tier": current_user.tier,
        "tokens_remaining": current_user.tokens_remaining,
        "created_at": current_user.created_at.isoformat(),
    }


@router.post("/role")
async def update_role(
    body: RoleUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if body.role not in ("farmer", "trader", "admin"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid role. Must be farmer, trader, or admin.", "code": "INVALID_ROLE"},
        )
    current_user.role = body.role
    await db.commit()
    return {"id": str(current_user.id), "role": current_user.role}
