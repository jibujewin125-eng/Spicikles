import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
import socketio

from app.core.config import settings
from app.core.redis import close_redis
# PAYMENT_GATE_REMOVED — payments router import removed
from app.routers import auth, rates, profit, traders, calendar, admin, contact, marketplace, activity, analytics, users, notifications, chat, geo, settings as settings_router, upload, scraper_health
from app.services.socket_service import sio

logging.basicConfig(
    level=logging.INFO,
    format='{"timestamp": "%(asctime)s", "level": "%(levelname)s", "logger": "%(name)s", "message": "%(message)s"}',
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.scrapers.scheduler import start_scheduler, daily_scrape

    # In dev mode (DEBUG=1), auto-run alembic migrations on startup.
    # In production, migrations must be run explicitly: alembic upgrade head
    if settings.debug:
        try:
            import subprocess
            result = subprocess.run(
                ["alembic", "upgrade", "head"],
                capture_output=True, text=True, timeout=30,
                cwd=os.path.join(os.path.dirname(os.path.dirname(__file__))),
            )
            if result.returncode != 0:
                logging.warning(f"Alembic auto-upgrade failed: {result.stderr}")
            else:
                logging.info("Alembic: migrations applied (dev mode)")
        except Exception as e:
            logging.warning(f"Alembic auto-upgrade skipped: {e}")

    start_scheduler()
    try:
        await daily_scrape()
    except Exception as e:
        logging.warning(f"Startup scrape failed: {e}")
    yield
    await close_redis()


_fastapi_app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

_fastapi_app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


from fastapi.exceptions import HTTPException as FastAPIHTTPException
from fastapi.exceptions import RequestValidationError

@_fastapi_app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    details = []
    for err in errors:
        loc = " → ".join(str(l) for l in err.get("loc", []))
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
    logging.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "Something went wrong. Please try again later.", "code": "INTERNAL_ERROR"},
    )


_fastapi_app.include_router(auth.router)
_fastapi_app.include_router(rates.router)
_fastapi_app.include_router(profit.router)
_fastapi_app.include_router(traders.router)
_fastapi_app.include_router(calendar.router)
# PAYMENT_GATE_REMOVED — payments.router was here
_fastapi_app.include_router(admin.router)
_fastapi_app.include_router(contact.router)
_fastapi_app.include_router(marketplace.router)
_fastapi_app.include_router(activity.router)
_fastapi_app.include_router(analytics.router)
_fastapi_app.include_router(users.router)
_fastapi_app.include_router(notifications.router)
_fastapi_app.include_router(chat.router)
_fastapi_app.include_router(geo.router)
_fastapi_app.include_router(settings_router.router)
_fastapi_app.include_router(upload.router)
_fastapi_app.include_router(scraper_health.router)
# PAYMENT_GATE_REMOVED — _fastapi_app.include_router(payments.router) was here

os.makedirs(settings.upload_dir, exist_ok=True)
_fastapi_app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@_fastapi_app.get("/health")
async def health():
    return {"status": "healthy", "version": "1.0.0"}


# Wrap FastAPI with Socket.IO so both HTTP and WebSocket work
# uvicorn app.main:app  →  serves this socket_app which delegates to _fastapi_app
app = socketio.ASGIApp(sio, other_asgi_app=_fastapi_app, socketio_path="socket.io")
