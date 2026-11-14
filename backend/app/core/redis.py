import asyncio
import logging
from contextlib import suppress

import redis.asyncio as aioredis

from app.core.config import settings

logger = logging.getLogger("spicikles.redis")

redis_client: aioredis.Redis | None = None

# The client and its connection pool are bound to the event loop that
# created them. A process that runs more than one loop - the test suite
# does, and a reloading worker can - would otherwise try to close a pool
# from a loop that no longer exists, and the failure arrives from deep
# inside the transport as "Event loop is closed". Remembering the owning
# loop lets the module tell "close this" from "drop this".
_redis_loop: asyncio.AbstractEventLoop | None = None
_redis_lock: asyncio.Lock | None = None
_redis_lock_loop: asyncio.AbstractEventLoop | None = None


def _lock_for_loop() -> asyncio.Lock:
    """The creation lock, bound to the loop that is running now.

    ``asyncio.Lock`` binds itself to the first loop that awaits it and
    refuses to be used from another one, so a lock carried across loops
    has to be replaced rather than reused.
    """
    global _redis_lock, _redis_lock_loop
    loop = asyncio.get_running_loop()
    if _redis_lock is None or _redis_lock_loop is not loop:
        _redis_lock = asyncio.Lock()
        _redis_lock_loop = loop
    return _redis_lock


async def get_redis() -> aioredis.Redis | None:
    global redis_client, _redis_loop
    if redis_client is not None:
        if _redis_loop is asyncio.get_running_loop():
            return redis_client
        # The cached client belongs to a loop that has finished. Its
        # connection pool cannot be used from this loop, so it is dropped
        # and a fresh one is built.
        logger.warning("Redis client belongs to a finished event loop - replacing it")
        redis_client = None
        _redis_loop = None

    async with _lock_for_loop():
        if redis_client is not None:
            return redis_client

        if not settings.redis_url:
            logger.warning("Redis not configured — caching disabled")
            return None

        client: aioredis.Redis | None = None
        try:
            client = aioredis.from_url(
                settings.redis_url,
                decode_responses=True,
                socket_connect_timeout=2,
                socket_timeout=2,
            )
            await client.ping()
            redis_client = client
            _redis_loop = asyncio.get_running_loop()
            logger.info("Connected to Redis")
            return redis_client
        except Exception as e:  # noqa: BLE001 — any connect/ping failure means
            # "no cache layer"; degrade gracefully (logged) rather than fail.
            logger.warning(f"Redis unavailable ({e}) — running without cache")
            if client is not None:
                with suppress(Exception):
                    await client.aclose()
            redis_client = None
            _redis_loop = None
            return None


async def close_redis():
    """Release the Redis client.

    The client's connection pool belongs to the event loop that created
    it. Closing it from a different loop raises "Event loop is closed"
    from inside the transport, and the shutdown then fails over a cache
    that was never going to be used again - so a client owned by another
    loop is dropped rather than closed.
    """
    global redis_client, _redis_loop
    client = redis_client
    owner = _redis_loop
    redis_client = None
    _redis_loop = None
    if not client:
        return
    try:
        running_loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    if owner is not None and owner is not running_loop:
        logger.warning(
            "Redis client belongs to another event loop - dropping it without closing"
        )
        return
    try:
        await client.aclose()
    except Exception as e:  # noqa: BLE001 — a cache that will not close must
        # not take the shutdown down with it.
        logger.warning(f"Redis close failed ({e}) - continuing shutdown")
