"""Backward-compatible seam for password-reset email delivery.

The implementation now lives in the centralized email service. This module
keeps the ``(email, url)`` signature used by the auth router and by existing
tests, so no authentication code needs to change.
"""

import logging

from app.core.database import async_session_factory
from app.services.email.email_service import (
    send_password_reset_email as _central_send,
)

logger = logging.getLogger("spicikles.email")


async def get_resend_email_sender():
    """Dependency seam: tests override this to capture links without email."""
    return send_password_reset_email


async def send_password_reset_email(recipient_email: str, reset_url: str) -> bool:
    """Send a reset link through the centralized, logged email pipeline."""
    async with async_session_factory() as db:
        try:
            ok = await _central_send(
                db, recipient=recipient_email, reset_url=reset_url
            )
            await db.commit()
            return ok
        except Exception:  # noqa: BLE001 — provider failures must not leak
            await db.rollback()
            logger.exception("Password reset email failed")
            return False
