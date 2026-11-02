"""Emergency-control gate.

Runs on every request and refuses activity that an administrator has paused.
This is the enforcement point that makes the emergency controls real rather than
decorative: without it, a control would only change an indicator on the admin
page.

Enforcement is deliberately narrow. Each control blocks only the write it is
named for, and never blocks reads — so pausing new listings does not hide
existing ones, and maintenance mode does not break pages that are already open
or prevent anyone from signing out.
"""

from __future__ import annotations

import logging

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.database import async_session_factory
from app.services import emergency

logger = logging.getLogger(__name__)

# Paths that never need a database round trip, to keep health checks and CORS
# preflight cheap.
_NEVER_GATED = ("/health", "/emergency-status")


class EmergencyGateMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        method = request.method

        if method == "OPTIONS" or any(path.startswith(p) for p in _NEVER_GATED):
            return await call_next(request)

        async with async_session_factory() as session:
            try:
                states = await emergency.get_cached_states(session)
            except Exception:
                # get_cached_states already fails open; this is a final guard so
                # the gate can never itself take the API down.
                logger.warning(
                    "Emergency gate bypassed: state lookup failed.", exc_info=True
                )
                return await call_next(request)

        maintenance = states.get(emergency.MAINTENANCE_MODE)
        if (
            maintenance
            and maintenance.is_effective
            and not emergency.maintenance_bypasses(path)
        ):
            return JSONResponse(
                status_code=503,
                content={
                    "detail": "Spicikles is temporarily unavailable for maintenance.",
                    "code": "MAINTENANCE_MODE",
                    "reason": maintenance.reason,
                    "retry_after": 60,
                },
                headers={"Retry-After": "60"},
            )

        if emergency.is_listing_write(method, path):
            control = states.get(emergency.NEW_LISTINGS_PAUSED)
            if control and control.is_effective:
                return JSONResponse(
                    status_code=503,
                    content={
                        "detail": "New listings are temporarily paused by an administrator.",
                        "code": "NEW_LISTINGS_PAUSED",
                        "reason": control.reason,
                    },
                )

        if emergency.is_bidding_write(method, path):
            control = states.get(emergency.BIDDING_PAUSED)
            if control and control.is_effective:
                return JSONResponse(
                    status_code=503,
                    content={
                        "detail": "Bidding is temporarily paused by an administrator.",
                        "code": "BIDDING_PAUSED",
                        "reason": control.reason,
                    },
                )

        return await call_next(request)
