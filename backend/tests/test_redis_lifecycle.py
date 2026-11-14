"""Redis client lifecycle across event loops.

The client and its connection pool are bound to the event loop that
created them. The test suite gives every test its own loop, so the
module used to try to close a pool from a loop that no longer existed,
and the failure arrived from deep inside the transport as "Event loop is
closed" - which took down the application's shutdown path.

These tests pin the behaviour that makes that impossible: a client
owned by the loop that is running now is closed properly, and a client
owned by a loop that has finished is dropped rather than closed.
"""

import asyncio

from app.core import redis as redis_module


class _FakeRedis:
    def __init__(self):
        self.closed = False

    async def aclose(self):
        self.closed = True


def test_close_redis_drops_a_client_owned_by_a_finished_loop():
    fake = _FakeRedis()

    async def _first_loop():
        redis_module.redis_client = fake
        redis_module._redis_loop = asyncio.get_running_loop()

    asyncio.run(_first_loop())
    # The loop that created the client has finished by now.

    async def _second_loop():
        await redis_module.close_redis()

    asyncio.run(_second_loop())

    assert fake.closed is False, "a client from another loop must not be closed"
    assert redis_module.redis_client is None


def test_close_redis_closes_a_client_owned_by_the_running_loop():
    fake = _FakeRedis()

    async def _scenario():
        redis_module.redis_client = fake
        redis_module._redis_loop = asyncio.get_running_loop()
        await redis_module.close_redis()

    asyncio.run(_scenario())

    assert fake.closed is True
    assert redis_module.redis_client is None


def test_close_redis_is_harmless_when_nothing_is_open():
    async def _scenario():
        redis_module.redis_client = None
        redis_module._redis_loop = None
        await redis_module.close_redis()

    asyncio.run(_scenario())
