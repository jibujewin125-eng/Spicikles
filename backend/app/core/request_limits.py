"""Rate limits for the unauthenticated password-reset endpoints.

The project's original limiter is per-process. Redis, when available, makes
the limit shared by every backend instance, which matters for an endpoint an
attacker can spray from many addresses. When Redis is unavailable we fall
back to the existing in-memory limiter rather than failing closed and locking
everyone out of account recovery.
"""

from fastapi import HTTPException, status

from app.core.rate_limiter import check_rate_limit
from app.core.redis import get_redis

_LIMIT_PREFIX = "spicikles:reset-limit:"


def _too_many_requests(retry_after: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail={
            "detail": "Too many requests. Please try again later.",
            "code": "RATE_LIMITED",
        },
        headers={"Retry-After": str(max(retry_after, 1))},
    )


async def check_request_limit(
    key: str, *, max_attempts: int, window_seconds: int
) -> None:
    """Count one attempt against ``key`` for a fixed window, or raise 429."""
    redis = await get_redis()
    if redis is None:
        check_rate_limit(key, max_attempts=max_attempts, window_seconds=window_seconds)
        return

    redis_key = f"{_LIMIT_PREFIX}{key}"
    try:
        count = await redis.incr(redis_key)
        if count == 1:
            await redis.expire(redis_key, window_seconds)
        if count > max_attempts:
            ttl = await redis.ttl(redis_key)
            raise _too_many_requests(ttl if ttl and ttl > 0 else window_seconds)
    except HTTPException:
        raise
    except Exception:  # noqa: BLE001 — Redis is an optimisation, not a gate:
        # a transport/auth failure degrades to the per-process limiter.
        check_rate_limit(key, max_attempts=max_attempts, window_seconds=window_seconds)
