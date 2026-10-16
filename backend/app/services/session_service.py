"""Server-side session binding for JWT revocation (F-02/F-07)."""
import hashlib
from datetime import datetime, timezone, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import ActiveSession


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def create_session(
    db: AsyncSession,
    *,
    user_id,
    jti: str,
    refresh_token: str,
    ip: str = "",
    device_info: str = "",
    user_agent: str | None = None,
) -> ActiveSession:
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days)
    row = ActiveSession(
        user_id=user_id,
        jti=jti,
        refresh_token_hash=hash_refresh_token(refresh_token),
        expires_at=expires_at,
        revoked=False,
        ip_address=ip or "",
        device_info=device_info or "",
        user_agent=user_agent,
    )
    db.add(row)
    await db.flush()
    return row


async def get_session_by_jti(db: AsyncSession, jti: str) -> ActiveSession | None:
    result = await db.execute(select(ActiveSession).where(ActiveSession.jti == jti))
    return result.scalar_one_or_none()


async def revoke_session_by_jti(db: AsyncSession, jti: str) -> bool:
    row = await get_session_by_jti(db, jti)
    if not row:
        return False
    row.revoked = True
    await db.flush()
    return True


async def revoke_all_user_sessions(db: AsyncSession, user_id) -> int:
    from sqlalchemy import update
    result = await db.execute(
        update(ActiveSession)
        .where(ActiveSession.user_id == user_id, ActiveSession.revoked == False)  # noqa: E712
        .values(revoked=True)
    )
    return result.rowcount or 0


def bump_token_version(user) -> None:
    user.token_version = (user.token_version or 0) + 1
