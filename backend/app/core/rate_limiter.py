import time
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from fastapi import HTTPException, status


_attempts: dict[str, list[float]] = defaultdict(list)


def check_rate_limit(key: str, max_attempts: int = 10, window_seconds: int = 60):
    now = time.time()
    window_start = now - window_seconds
    _attempts[key] = [t for t in _attempts[key] if t > window_start]

    if len(_attempts[key]) >= max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"detail": "Too many requests. Please try again later.", "code": "RATE_LIMITED"},
        )

    _attempts[key].append(now)


def check_cooldown(cooldown_timestamp: datetime | None, hours: int = 24) -> tuple[bool, int]:
    """Check if a cool-off period has elapsed.
    Returns (allowed, remaining_seconds)."""
    if cooldown_timestamp is None:
        return True, 0
    now = datetime.now(timezone.utc)
    elapsed = now - cooldown_timestamp
    cooloff_duration = timedelta(hours=hours)
    if elapsed >= cooloff_duration:
        return True, 0
    remaining = cooloff_duration - elapsed
    return False, int(remaining.total_seconds())
