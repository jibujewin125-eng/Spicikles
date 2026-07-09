import uuid

from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import User, UserUsageLog
from app.core.redis import get_redis


async def deduct_token(
    user_id: uuid.UUID,
    feature_key: str,
    db: AsyncSession,
) -> bool:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        return False

    if user.tier == "premium":
        return True

    if user.tokens_remaining <= 0:
        return False

    stmt = (
        update(User)
        .where(User.id == user_id, User.tokens_remaining > 0)
        .values(tokens_remaining=User.tokens_remaining - 1)
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        return False

    usage = UserUsageLog(
        user_id=user_id,
        feature_key=feature_key,
        tokens_deducted=1,
    )
    db.add(usage)

    redis_conn = await get_redis()
    if redis_conn:
        await redis_conn.decr(f"token_balance:{user_id}")

    return True


def token_gate(feature_key: str):
    async def gate(
        current_user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        allowed = await deduct_token(current_user.id, feature_key, db)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail={
                    "detail": f"This feature requires a premium subscription or available tokens.",
                    "code": "TOKEN_EXHAUSTED",
                    "upgrade_required": True,
                    "feature": feature_key,
                },
            )
        return current_user
    return gate
