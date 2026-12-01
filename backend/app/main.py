import asyncio
import logging
import os
import subprocess
import sys
from contextlib import asynccontextmanager, suppress

import socketio
from fastapi import FastAPI, Request, status
from fastapi.exceptions import (
    HTTPException as FastAPIHTTPException,
    RequestValidationError,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.redis import close_redis
from app.middleware.emergency_gate import EmergencyGateMiddleware

# PAYMENT_GATE_REMOVED — payments router import removed
from app.routers import (
    activity,
    admin,
    analytics,
    auth,
    calendar,
    chat,
    conversations,
    contact,
    email,
    email_webhooks,
    geo,
    help,
    marketplace,
    notifications,
    profit,
    push,
    rates,
    reports,
    reviews,
    scraper_health,
    settings as settings_router,
    traders,
    upload,
    users,
)
from app.services.socket_service import sio

logger = logging.getLogger(__name__)

logging.basicConfig(
    level=logging.INFO,
    format='{"timestamp": "%(asctime)s", "level": "%(levelname)s", "logger": "%(name)s", "message": "%(message)s"}',
)


# ---------------------------------------------------------------------------
# Startup migrations: explicit opt-in only.
#
# Launching the application must never mutate the database schema. Schema
# changes are applied deliberately:
#
#   * locally, by an operator explicitly running an alembic command against
#     the database they intend to change (see backend/docs/MIGRATION_RUNBOOK.md);
#   * in production, by the deploy workflow's explicit, order-guarded step;
#   * optionally at startup ONLY when RUN_MIGRATIONS_ON_STARTUP is set to an
#     explicit truthy value ("1", "true", "yes", "on"). The migration chain
#     itself is now data-safe — a model-driven 001 baseline plus guarded
#     (repeatable) incremental revisions — so enabling it on a real database
#     is a supported deploy convenience. It still remains opt-in: startup
#     never migrates unless explicitly asked.
#
# DEBUG deliberately plays no part in this. DEBUG also tunes engine echo and
# logging, and coupling schema changes to it is exactly what allowed a pending
# migration to sit one accidental `uvicorn app.main:app --reload` away from
# whatever DATABASE_URL happened to be configured (including the live
# Supabase connection).
# ---------------------------------------------------------------------------

_MIGRATION_OPT_IN_ENV = "RUN_MIGRATIONS_ON_STARTUP"
_TRUTHY = ("1", "true", "yes", "on")
_FALSY = ("", "0", "false", "no", "off")
_MIGRATION_TIMEOUT_SECONDS = 120


def _migration_opt_in() -> bool:
    """Read RUN_MIGRATIONS_ON_STARTUP, refusing ambiguity.

    Unset or false means "do not touch the schema at startup". Setting the
    variable to anything that is not a recognised boolean fails startup rather
    than guessing: a typo must never silently decide whether a production
    database gets its schema modified.
    """
    raw = os.environ.get(_MIGRATION_OPT_IN_ENV, "")
    value = raw.strip().lower()
    if value in _FALSY:
        return False
    if value in _TRUTHY:
        return True
    raise RuntimeError(
        f"{_MIGRATION_OPT_IN_ENV}={str(raw)!r} is not a recognised boolean. "
        "Set it to 1/true/yes/on to apply the (guarded, data-safe) migration "
        "chain at startup, or remove it to keep startup schema-safe."
    )


def maybe_run_startup_migrations() -> None:
    """Run `alembic upgrade head` ONLY when RUN_MIGRATIONS_ON_STARTUP opts in.

    Uses the interpreter's own alembic module (the bare `alembic` console
    command is only on PATH inside an activated venv) and the backend directory
    as the working directory so alembic.ini is found.
    """
    if not _migration_opt_in():
        return

    backend_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        capture_output=True,
        text=True,
        timeout=_MIGRATION_TIMEOUT_SECONDS,
        cwd=backend_root,
    )
    if result.returncode != 0:
        # An explicit opt-in that fails must stop the process: starting the app
        # on a schema that does not match the code is worse than not starting.
        raise RuntimeError(
            "RUN_MIGRATIONS_ON_STARTUP is enabled, but `alembic upgrade head` "
            f"failed (exit code {result.returncode}):\n{(result.stderr or result.stdout).strip()}"
        )
    logger.info("Alembic: migrations applied (RUN_MIGRATIONS_ON_STARTUP=on)")


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.scrapers.scheduler import start_scheduler
    from app.services.image_storage import report_storage_setup

    # Schema changes must NEVER happen as a side effect of launching the app.
    # See maybe_run_startup_migrations for the explicit opt-in contract.
    maybe_run_startup_migrations()

    # Say at boot how uploaded images will be stored. A wrong or missing
    # SUPABASE_URL otherwise surfaces much later as an upload that fails
    # with an error nobody can read - which is exactly how a deployment
    # ended up unable to take a profile photo at all.
    await report_storage_setup()

    start_scheduler()

    # Notification outbox: transient provider failures are retried in the
    # background so an email outage never breaks a marketplace operation.
    from app.services.email.queue_worker import start_queue_worker

    start_queue_worker()

    # The first scrape runs as a background task rather than being awaited here.
    #
    # Awaiting it made startup depend on several third-party price sites
    # responding. Each scraper retries with backoff, so one slow host held the
    # entire API from binding its port - the application was unavailable for
    # minutes because one price source was slow. Serving a request does not
    # require the first scrape to have finished, so it is deliberately kept off
    # the startup path. The task is retained so it is not garbage collected
    # mid-flight, and cancelled cleanly on shutdown.
    _startup_scrape = asyncio.create_task(_safe_startup_scrape())
    try:
        yield
    finally:
        _startup_scrape.cancel()
        with suppress(asyncio.CancelledError):
            await _startup_scrape
        from app.services.email.queue_worker import shutdown_queue_worker

        shutdown_queue_worker()
        await close_redis()


async def _safe_startup_scrape() -> None:
    """Run the first scrape, logging failure rather than propagating it."""
    from app.scrapers.scheduler import daily_scrape

    try:
        await daily_scrape()
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.warning("Startup scrape failed", exc_info=True)


_fastapi_app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

# Emergency controls are enforced here, application-wide, before any route
# handler runs.
#
# Registration order is deliberate. Starlette's add_middleware inserts at the
# front of the stack, so the middleware added *last* ends up outermost. Adding
# the gate first and CORS second therefore puts CORS on the outside, which means
# a 503 produced by the gate still carries the headers a browser needs in order
# to read it. Reversing these two lines would make gate responses unreadable
# from cross-origin clients.
_fastapi_app.add_middleware(EmergencyGateMiddleware)

_fastapi_app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@_fastapi_app.middleware("http")
async def rls_context_middleware(request: Request, call_next):
    # F-05: extract the subject without DB access and bind it for FORCE RLS.
    # Full validation happens later in get_current_user; here we only carry
    # the claimed subject so row policies see the right principal.
    from app.core import rls as _rls
    from app.core.auth import decode_token

    token = request.cookies.get("access_token")
    if not token:
        authz = request.headers.get("authorization", "")
        if authz.lower().startswith("bearer "):
            token = authz[7:].strip()
    user_id: str | None = None
    if token:
        try:
            payload = decode_token(token)
            if payload.get("type") == "access" and payload.get("sub"):
                user_id = str(payload["sub"])
        except Exception:  # noqa: BLE001 — a corrupt cookie/header must fall
            # back to anonymous RLS context; the JWT lib raises heterogeneous
            # errors (signature, expiry, malformed payload) on untrusted input.
            user_id = None
    token_ctx = _rls.set_current_user_id(user_id)
    try:
        return await call_next(request)
    finally:
        _rls.reset_current_user_id(token_ctx)


@_fastapi_app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    # F-34: nosniff (and minimal hardening headers) on every backend
    # response, including /uploads static files.
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@_fastapi_app.middleware("http")
async def body_limit_middleware(request: Request, call_next):
    # F-11: global multipart guard so a single huge body cannot force disk
    # spooling + full in-memory copies before route-level checks run.
    # 6 MB headroom above the 5 MB image limit.
    if request.method in ("POST", "PUT", "PATCH"):
        cl = request.headers.get("content-length")
        try:
            if cl is not None and int(cl) > 6 * 1024 * 1024:
                return JSONResponse(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    content={
                        "detail": "Request body too large",
                        "code": "BODY_TOO_LARGE",
                    },
                )
        except ValueError:
            pass
    return await call_next(request)


@_fastapi_app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    details = []
    for err in errors:
        loc = " → ".join(str(part) for part in err.get("loc", []))
        details.append(f"{loc}: {err.get('msg', 'Invalid')}")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": "; ".join(details), "code": "VALIDATION_ERROR"},
    )


@_fastapi_app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    if isinstance(exc, FastAPIHTTPException):
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "code": "HTTP_ERROR"},
        )
    # exc_info=exc keeps the full traceback without relying on the ambient
    # sys.exc_info() state of Starlette's dispatch.
    logger.error("Unhandled exception", exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Something went wrong. Please try again later.",
            "code": "INTERNAL_ERROR",
        },
    )


_fastapi_app.include_router(auth.router)
_fastapi_app.include_router(rates.router)
_fastapi_app.include_router(profit.router)
_fastapi_app.include_router(traders.router)
_fastapi_app.include_router(calendar.router)
# PAYMENT_GATE_REMOVED — payments.router was here
_fastapi_app.include_router(admin.router)
_fastapi_app.include_router(contact.router)
_fastapi_app.include_router(help.router)
_fastapi_app.include_router(reviews.router)
_fastapi_app.include_router(marketplace.router)
_fastapi_app.include_router(activity.router)
_fastapi_app.include_router(analytics.router)
_fastapi_app.include_router(users.router)
_fastapi_app.include_router(notifications.router)
_fastapi_app.include_router(chat.router)
_fastapi_app.include_router(conversations.router)
_fastapi_app.include_router(geo.router)
_fastapi_app.include_router(settings_router.router)
_fastapi_app.include_router(email.router)
_fastapi_app.include_router(email_webhooks.router)
_fastapi_app.include_router(push.router)
_fastapi_app.include_router(reports.router)
_fastapi_app.include_router(upload.router)
_fastapi_app.include_router(scraper_health.router)
# PAYMENT_GATE_REMOVED — _fastapi_app.include_router(payments.router) was here

os.makedirs(settings.upload_dir, exist_ok=True)
_fastapi_app.mount(
    "/uploads", StaticFiles(directory=settings.upload_dir), name="uploads"
)


@_fastapi_app.get("/health")
async def health():
    return {"status": "healthy", "version": "1.0.0"}


@_fastapi_app.get("/emergency-status")
async def emergency_status():
    """Public, unauthenticated status of the emergency controls.

    Deliberately reachable during maintenance mode: the frontend reads it to
    explain to a user why the platform is unavailable, instead of showing a bare
    network error. It exposes only whether a control is engaged and the
    operator-supplied reason — never who engaged it or any internal detail.
    """
    from app.core.database import async_session_factory
    from app.services import emergency as emergency_service

    async with async_session_factory() as session:
        states = await emergency_service.get_cached_states(session)

    return {
        "maintenance_mode": states[emergency_service.MAINTENANCE_MODE].is_effective,
        "new_listings_paused": states[
            emergency_service.NEW_LISTINGS_PAUSED
        ].is_effective,
        "bidding_paused": states[emergency_service.BIDDING_PAUSED].is_effective,
        "reason": states[emergency_service.MAINTENANCE_MODE].reason,
    }


@_fastapi_app.get("/public/settings")
async def public_settings():
    """Settings that are safe to show an unauthenticated client.

    Only rows explicitly marked ``is_public`` are returned, so an administrator
    adding a public setting makes it visible without a code change, and a setting
    that is not marked public can never leak through this route.

    Reads never raise: if the table cannot be reached the documented defaults are
    returned, because a footer that cannot render its support address is worse than
    a footer showing the address it was built with.
    """
    from app.services import runtime_config

    values = await runtime_config.public_settings()
    return {"settings": values}


# Wrap FastAPI with Socket.IO so both HTTP and WebSocket work
# uvicorn app.main:app  →  serves this socket_app which delegates to _fastapi_app
app = socketio.ASGIApp(sio, other_asgi_app=_fastapi_app, socketio_path="socket.io")
