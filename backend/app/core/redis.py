import asyncio
import logging

import redis.asyncio as aioredis

from app.core.config import settings

logger = logging.getLogger("spicikles.redis")

redis_client: aioredis.Redis | None = None
_redis_lock = asyncio.Lock()


async def get_redis() -> aioredis.Redis | None:
    global redis_client
    if redis_client is not None:
        return redis_client

    async with _redis_lock:
        if redis_client is not None:
            return redis_client

        if not settings.redis_url:
            logger.warning("Redis not configured — caching disabled")
            return None

        try:
            redis_client = aioredis.from_url(
                settings.redis_url,
                decode_responses=True,
                socket_connect_timeout=2,
                socket_timeout=2,
            )
            await redis_client.ping()
            logger.info("Connected to Redis")
            return redis_client
        except Exception as e:  # noqa: BLE001 — any connect/ping failure means
            # "no cache layer"; degrade gracefully (logged) rather than fail.
            logger.warning(f"Redis unavailable ({e}) — running without cache")
            redis_client = None
            return None


async def close_redis():
    global redis_client
    if redis_client:
        await redis_client.close()
        redis_client = None
