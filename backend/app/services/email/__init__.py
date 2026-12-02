"""Centralized email and notification infrastructure.

All outbound email goes through :mod:`app.services.email.email_service`.
No other module initializes a Resend client directly.
"""

from app.services.email.email_service import (
    send_email,
    send_verification_email,
    send_password_reset_email,
    send_password_changed_email,
    send_welcome_email,
    send_new_bid_email,
    send_bid_update_email,
    send_message_notification_email,
    send_support_confirmation_email,
    send_admin_alert_email,
    send_security_alert_email,
)

__all__ = [
    "send_email",
    "send_verification_email",
    "send_password_reset_email",
    "send_password_changed_email",
    "send_welcome_email",
    "send_new_bid_email",
    "send_bid_update_email",
    "send_message_notification_email",
    "send_support_confirmation_email",
    "send_admin_alert_email",
    "send_security_alert_email",
]
