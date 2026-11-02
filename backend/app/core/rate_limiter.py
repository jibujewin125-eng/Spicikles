import os
import time
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status

_attempts: dict[str, list[float]] = defaultdict(list)


def check_rate_limit(key: str, max_attempts: int = 10, window_seconds: int = 60):
    # F-18: TEST_MODE no longer disables limiting outright (which left every
    # gated endpoint wide open in test). Tests get a generous budget instead.
    if os.environ.get("TEST_MODE") == "1":
        max_attempts = max(max_attempts, 1000)
    now = time.time()
    window_start = now - window_seconds
    bucket = [t for t in _attempts[key] if t > window_start]
    # Evict empty/expired buckets so keys do not accumulate forever.
    if not bucket and key in _attempts:
        _attempts.pop(key, None)
    else:
        _attempts[key] = bucket

    if len(bucket) >= max_attempts:
        oldest = bucket[0] if bucket else now
        retry_after = int(window_seconds - (now - oldest)) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": "Too many requests. Please try again later.",
                "code": "RATE_LIMITED",
            },
            headers={"Retry-After": str(max(retry_after, 1))},
        )

    _attempts[key].append(now)


def check_cooldown(
    cooldown_timestamp: datetime | None, hours: int = 24
) -> tuple[bool, int]:
    """Check if a cool-off period has elapsed.
    Returns (allowed, remaining_seconds)."""
    if cooldown_timestamp is None:
        return True, 0
    now = datetime.now(UTC)
    elapsed = now - cooldown_timestamp
    cooloff_duration = timedelta(hours=hours)
    if elapsed >= cooloff_duration:
        return True, 0
    remaining = cooloff_duration - elapsed
    return False, int(remaining.total_seconds())
