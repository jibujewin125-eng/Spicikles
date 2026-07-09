import time
from collections import defaultdict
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
