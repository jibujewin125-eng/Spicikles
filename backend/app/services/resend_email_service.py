"""Resend transactional email delivery (backend only).

Uses the official Python SDK's async transport so a slow mail provider never
blocks FastAPI's event loop. Delivery failures are logged without the reset
URL, token or recipient address and are never surfaced to the caller as an
account-existence oracle.
"""

import logging

import resend

from app.core.config import settings
from app.services.password_reset_service import reset_email_html

logger = logging.getLogger("spicikles.email")


async def get_resend_email_sender():
    """Dependency seam: tests override this to capture links without email."""
    return send_password_reset_email


async def send_password_reset_email(recipient_email: str, reset_url: str) -> bool:
    """Send one reset link. Returns True only on an accepted API response."""
    if not settings.resend_api_key:
        logger.warning("Resend is not configured; password reset email was not sent")
        return False

    try:
        resend.api_key = settings.resend_api_key
        # 10s bound: a stalled provider must not keep a worker busy for long.
        resend.default_async_http_client = resend.HTTPXClient(timeout=10)
        params: dict = {
            "from": settings.email_from,
            "to": [recipient_email],
            "subject": "Reset your Spicikles password",
            "html": reset_email_html(reset_url),
        }
        result = await resend.Emails.send_async(params)
        return bool(result)
    except Exception as exc:  # noqa: BLE001 — SDK/HTTP errors are heterogeneous;
        # log only the class name so no token, URL or recipient can leak.
        logger.error("Password reset email delivery failed (%s)", type(exc).__name__)
        return False
