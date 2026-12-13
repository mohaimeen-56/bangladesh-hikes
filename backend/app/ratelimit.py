"""Tiny in-memory sliding-window rate limiter.

Good enough for a single process. Swap for Redis when running several workers.
"""
from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

_hits: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()


def reset() -> None:
    with _lock:
        _hits.clear()


def check(key: str, max_calls: int, per_seconds: int) -> None:
    """Record one hit for `key`; raise 429 once it exceeds max_calls in the window."""
    now = time.monotonic()
    with _lock:
        window = _hits[key]
        while window and now - window[0] > per_seconds:
            window.popleft()
        if len(window) >= max_calls:
            retry = int(per_seconds - (now - window[0])) + 1
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                f"Too many attempts. Try again in {retry} seconds.",
                headers={"Retry-After": str(retry)},
            )
        window.append(now)


def limit(name: str, max_calls: int, per_seconds: int):
    """Return a dependency that allows max_calls per client IP in the window.

    Behind a reverse proxy, run uvicorn with --proxy-headers and
    --forwarded-allow-ips so request.client is the real visitor.
    """

    def dependency(request: Request) -> None:
        ip = request.client.host if request.client else "unknown"
        check(f"{name}:{ip}", max_calls, per_seconds)

    return dependency
