"""Public, signature-verified Resend webhook endpoint."""

import logging

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.services.email.email_events import (
    WebhookVerificationErrorLocal,
    process_webhook_event,
    verify_webhook,
)

router = APIRouter(prefix="/webhooks", tags=["webhooks"])
logger = logging.getLogger("spicikles.email")


@router.post("/resend")
async def resend_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    # Public endpoint: bound the body to a small limit before reading it.
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > 64 * 1024:
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={"detail": "Payload too large", "code": "PAYLOAD_TOO_LARGE"},
        )
    chunks = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > 64 * 1024:
            return JSONResponse(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                content={"detail": "Payload too large", "code": "PAYLOAD_TOO_LARGE"},
            )
        chunks.append(chunk)
    body = b"".join(chunks)
    if len(body) > 64 * 1024:
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={"detail": "Payload too large", "code": "PAYLOAD_TOO_LARGE"},
        )
    try:
        payload = verify_webhook(body, request.headers)
    except WebhookVerificationErrorLocal:
        # Never log the payload or signature.
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Invalid signature", "code": "INVALID_SIGNATURE"},
        )

    # Svix's message id is the stable deduplication key for retries.
    try:
        await process_webhook_event(
            db, payload, event_id=request.headers.get("svix-id")
        )
        await db.commit()
    except Exception:  # noqa: BLE001 — a DB error must not cause infinite retries
        await db.rollback()
        logger.exception("Webhook event processing failed")
    # Always 200: Resend retries on non-2xx; duplicates are idempotent.
    return {"status": "ok"}
