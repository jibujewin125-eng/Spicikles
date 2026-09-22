import logging
from datetime import datetime, timezone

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
                <p><strong>Time:</strong> {datetime.now(timezone.utc).isoformat()}</p>
                <p>To send a recovery code, go to the Admin Console and use the "Send Recovery Code" action for this user.</p>
            """,
        )
        response = sg.send(mail)
        logger.info(f"Recovery request email sent, status: {response.status_code}")
    except Exception as e:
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
        logger.info(f"Recovery code email sent to {user_email}, status: {response.status_code}")
    except Exception as e:
        logger.error(f"Failed to send recovery code email: {e}")
