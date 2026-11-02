import logging
from datetime import UTC, datetime

from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

from app.core.config import settings

logger = logging.getLogger("spicikles.email")


async def send_recovery_request_email(user_email: str, user_name: str):
    if not settings.sendgrid_api_key or not settings.alert_email_to:
        logger.warning("SendGrid not configured, skipping recovery request email")
        return
    try:
        sg = SendGridAPIClient(settings.sendgrid_api_key)
        mail = Mail(
            from_email=settings.alert_email_from,
            to_emails=settings.alert_email_to,
            subject="[Spicikles] Account Recovery Request",
            html_content=f"""
                <h3>Account Recovery Request</h3>
                <p><strong>User:</strong> {user_name} ({user_email})</p>
                <p><strong>Request Type:</strong> 2FA Recovery</p>
                <p><strong>Time:</strong> {datetime.now(UTC).isoformat()}</p>
                <p>To send a recovery code, go to the Admin Console and use the "Send Recovery Code" action for this user.</p>
            """,
        )
        response = sg.send(mail)
        logger.info(f"Recovery request email sent, status: {response.status_code}")
    except Exception as e:  # noqa: BLE001 — SendGrid external API call:
        # raises heterogeneous errors (auth, rate-limit, 5xx, network, parse).
        logger.error(f"Failed to send recovery request email: {e}")


async def send_recovery_code_email(user_email: str, user_name: str, recovery_code: str):
    if not settings.sendgrid_api_key:
        logger.warning("SendGrid not configured, skipping recovery code email")
        return
    try:
        sg = SendGridAPIClient(settings.sendgrid_api_key)
        mail = Mail(
            from_email=settings.alert_email_from,
            to_emails=user_email,
            subject="[Spicikles] Your Account Recovery Code",
            html_content=f"""
                <h3>Account Recovery Code</h3>
                <p>Hi {user_name},</p>
                <p>Your account recovery code is:</p>
                <p style="font-size:24px; font-weight:bold; letter-spacing:4px; text-align:center; padding:16px; background:#f5f5f5; border-radius:8px;">{recovery_code}</p>
                <p>This code is valid for <strong>24 hours</strong>.</p>
                <p>Use this code to log in to your account. You'll be prompted to set up two-factor authentication again.</p>
                <p>If you didn't request this code, please contact support immediately.</p>
            """,
        )
        response = sg.send(mail)
        logger.info(
            f"Recovery code email sent to {user_email}, status: {response.status_code}"
        )
    except Exception as e:  # noqa: BLE001 — SendGrid external API call:
        # heterogeneous errors (auth, network, rate-limit, parse) all map to failure.
        logger.error(f"Failed to send recovery code email: {e}")


async def send_support_reply_email(
    contact_email: str,
    subject: str,
    body_text: str,
) -> bool:
    """Deliver a support reply that the sender can read outside the widget.

    Returns ``success`` so the caller can record whether delivery actually
    happened; when SendGrid is not configured the reply still exists in the
    console, it is only reachable through the widget. Escaping stays the mail
    provider's job for HTML, and the body is rendered in the HTML part with
    potentially harmful characters replaced first.
    """
    if not settings.sendgrid_api_key:
        logger.warning(
            "SendGrid not configured, support reply stored without email delivery"
        )
        return False
    try:
        from html import escape

        sg = SendGridAPIClient(settings.sendgrid_api_key)
        mail = Mail(
            from_email=settings.alert_email_from,
            to_emails=contact_email,
            subject=f"[Spicikles] {subject}"[:998],
            html_content=f"""
                <h3>Support reply</h3>
                <p><strong>Topic:</strong> {escape(subject)}</p>
                <p style="white-space:pre-wrap;">{escape(body_text)}</p>
                <hr />
                <p style="font-size:12px;color:#666;">This email concerns a Spicikles support conversation. If you did not request help, please ignore it.</p>
            """,
        )
        response = sg.send(mail)
        logger.info(f"Support reply email sent, status: {response.status_code}")
        return 200 <= response.status_code < 300
    except Exception as e:  # noqa: BLE001 — SendGrid external API:
        # heterogeneous errors (auth, network, 5xx, rate-limit) mapped to failure.
        logger.error(f"Failed to send support reply email: {e}")
        return False
