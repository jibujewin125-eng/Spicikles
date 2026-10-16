import logging

from fastapi import APIRouter, Request
from pydantic import BaseModel, EmailStr, Field
from typing import Optional

from app.core.rate_limiter import check_rate_limit

logger = logging.getLogger("spicikles.contact")

router = APIRouter(prefix="/contact", tags=["contact"])


class ContactMessage(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    subject: Optional[str] = Field(default="", max_length=150)
    message: str = Field(min_length=1, max_length=2000)


@router.post("/send")
async def send_contact_message(body: ContactMessage, request: Request):
    # F-19: strict per-IP rate limit + bounded fields + no PII in logs.
    # Outbound email (SendGrid) stays unwired: this endpoint only logs that a
    # message was received. Wire captcha + auth before enabling sending.
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"contact:{client_ip}", max_attempts=5, window_seconds=3600)
    logger.info("Contact message received (name/email redacted)")
    # In production, send via email service (SendGrid, etc.)
    return {"status": "ok", "detail": "Message received. We'll get back to you soon."}
