import uuid
from datetime import UTC, datetime

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import decode_token
from app.core.database import get_db
from app.core.permissions import permissions_for_role
from app.models import AdminAssignment, User

security = HTTPBearer(auto_error=False)

# Error codes the frontend keys off. Kept stable so the client can render a
# specific message rather than a generic failure.
CODE_NOT_AUTHENTICATED = "NOT_AUTHENTICATED"
CODE_INVALID_TOKEN = "INVALID_TOKEN"
CODE_ACCOUNT_SUSPENDED = "ACCOUNT_SUSPENDED"
CODE_ACCOUNT_DISABLED = "ACCOUNT_DISABLED"
CODE_NOT_ADMIN = "NOT_ADMIN"
CODE_FORBIDDEN = "FORBIDDEN"


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    # Prefer a valid Bearer token, but accept the HttpOnly cookie as fallback.
    # A stale/invalid cookie must not shadow a valid Authorization header
    # (F-25): try each candidate in order until one validates.
    candidates: list[str] = []
    if credentials:
        candidates.append(credentials.credentials)
    cookie_token = request.cookies.get("access_token")
    if cookie_token:
        candidates.append(cookie_token)
    # Also accept __Host- prefixed name if ever adopted (F-29 future-proof).
    host_token = request.cookies.get("__Host-access_token")
    if host_token:
        candidates.append(host_token)

    if not candidates:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Not authenticated", "code": CODE_NOT_AUTHENTICATED},
            headers={"WWW-Authenticate": "Bearer"},
        )

    last_error: HTTPException | None = None
    for token in candidates:
        payload = decode_token(token)
        user_id = payload.get("sub")
        token_type = payload.get("type")

        if not user_id or token_type != "access":
            last_error = HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "detail": "Invalid or expired access token",
                    "code": CODE_INVALID_TOKEN,
                },
                headers={"WWW-Authenticate": "Bearer"},
            )
            continue

        try:
            uid = uuid.UUID(user_id)
        except (ValueError, TypeError):
            last_error = HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "detail": "Invalid or expired access token",
                    "code": CODE_INVALID_TOKEN,
                },
                headers={"WWW-Authenticate": "Bearer"},
            )
            continue

        result = await db.execute(select(User).where(User.id == uid))
        user = result.scalar_one_or_none()

        if not user:
            last_error = HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"detail": "User not found", "code": CODE_INVALID_TOKEN},
            )
            continue

        # Token-version revocation (F-02): logout / password change /
        # revoke-all bump the epoch; stale tokens are rejected.
        token_ver = payload.get("ver", 0)
        try:
            token_ver = int(token_ver)
        except (TypeError, ValueError):
            token_ver = -1
        if (user.token_version or 0) != token_ver:
            last_error = HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "detail": "Session has been revoked. Please sign in again.",
                    "code": CODE_INVALID_TOKEN,
                },
                headers={"WWW-Authenticate": "Bearer"},
            )
            continue

        # Deleted/anonymised accounts are invisible (F-06).
        if user.deleted_at is not None:
            last_error = HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": "This account has been deactivated.",
                    "code": CODE_ACCOUNT_DISABLED,
                },
            )
            continue

        # ------------------------------------------------------------------
        # Account status enforcement.
        # ------------------------------------------------------------------
        if not user.is_active:
            last_error = HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": "This account has been deactivated.",
                    "code": CODE_ACCOUNT_DISABLED,
                },
            )
            continue

        if user.suspended_at is not None:
            expires = user.suspension_expires_at
            # Normalize naive datetimes to UTC (F-26): comparing naive with
            # aware raises TypeError -> 500. Treat naive as UTC.
            if expires is not None and expires.tzinfo is None:
                expires = expires.replace(tzinfo=UTC)
            expired = expires is not None and expires <= datetime.now(UTC)
            if not expired:
                last_error = HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "detail": "This account is suspended.",
                        "code": CODE_ACCOUNT_SUSPENDED,
                        "reason": user.suspension_reason,
                        "suspended_until": (expires.isoformat() if expires else None),
                    },
                )
                continue
            # Lazily lift a timed suspension that has elapsed.
            user.suspended_at = None
            user.suspension_reason = None
            user.suspension_expires_at = None
            user.suspended_by = None

        return user

    raise last_error or HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={
            "detail": "Invalid or expired access token",
            "code": CODE_INVALID_TOKEN,
        },
        headers={"WWW-Authenticate": "Bearer"},
    )


def require_role(*roles: str):
    """Existing account-type guard, unchanged in behaviour.

    This protects on ``users.role`` ('farmer' | 'trader' | 'admin'). It is the
    right guard for farmer/trader endpoints. Administrative capability is a
    separate concern — see ``require_permission``.
    """

    async def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": f"Role '{current_user.role}' not authorized for this action",
                    "code": CODE_FORBIDDEN,
                },
            )
        return current_user

    return role_checker


async def get_admin_assignment(db: AsyncSession, user: User) -> AdminAssignment | None:
    result = await db.execute(
        select(AdminAssignment).where(AdminAssignment.user_id == user.id)
    )
    return result.scalar_one_or_none()


async def get_admin_role(db: AsyncSession, user: User) -> str | None:
    """Return the account's administrative role, or None if it has none.

    Administrative capability requires *both* an account type of 'admin' and an
    assignment row. This means removing an assignment revokes access
    immediately, without touching ``users.role``.
    """
    if user.role != "admin":
        return None
    assignment = await get_admin_assignment(db, user)
    return assignment.admin_role if assignment else None


class AdminContext:
    """Resolved administrative identity for the current request.

    ``admin_role`` is None when the account is of type 'admin' but holds no
    assignment — such an account is authenticated but has no administrative
    capability at all, rather than implicit full access.
    """

    __slots__ = ("user", "admin_role", "permissions")

    def __init__(self, user: User, admin_role: str | None):
        self.user = user
        self.admin_role = admin_role
        self.permissions = permissions_for_role(admin_role)

    def can(self, permission: str) -> bool:
        return permission in self.permissions


async def get_admin_context(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AdminContext:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Admin access required", "code": CODE_NOT_ADMIN},
        )
    admin_role = await get_admin_role(db, current_user)
    return AdminContext(current_user, admin_role)


def require_permission(*required: str):
    """Guard an endpoint on one or more administrative permissions.

    Every requested permission must be held. Because the role comes from the
    database on each request, revoking an assignment takes effect on the next
    call rather than at token expiry.
    """

    async def permission_checker(
        ctx: AdminContext = Depends(get_admin_context),
    ) -> AdminContext:
        missing = [p for p in required if not ctx.can(p)]
        if missing:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": "You do not have permission to perform this action.",
                    "code": CODE_FORBIDDEN,
                    "required": list(required),
                    "missing": missing,
                    "admin_role": ctx.admin_role,
                },
            )
        return ctx

    return permission_checker


def feature_gate(flag_key: str, *, message: str):
    """Refuse a request when a platform feature flag is switched off.

    Attached at router level so every route beneath it is covered by a single
    declaration, which means a new route cannot be added to a gated surface and
    silently forget to honour the flag.

    This is deliberately not an authorization check. A flag is an operational
    switch that an administrator may turn off to withdraw a working feature; a
    permission decides who may do what. Keeping them separate means turning a
    feature off does not look like a privilege change in the audit trail.

    Flags are read with the same isolated-session helper as every other runtime
    setting, so a flag table that cannot be reached leaves the feature working
    rather than taking the endpoint down with it.
    """

    async def flag_checker() -> None:
        from app.services import runtime_config

        if not await runtime_config.flag_enabled(flag_key):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": message,
                    "code": "FEATURE_DISABLED",
                    "feature": flag_key,
                },
            )

    return flag_checker
