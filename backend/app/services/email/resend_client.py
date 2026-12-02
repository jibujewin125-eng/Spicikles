"""Single Resend client for the whole application.

Initialized once with the backend-only API key. All email delivery goes
through :meth:`ResendClient.send_async`; no other module creates its own
client or sets ``resend.api_key``.
"""

import logging

import resend

from app.core.config import settings

logger = logging.getLogger("spicikles.email")


class ResendClient:
    """Lazy singleton wrapper around the official async SDK."""

    _instance: "ResendClient | None" = None

    def __new__(cls) -> "ResendClient":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._configured = False
        return cls._instance

    @property
    def available(self) -> bool:
        return bool(settings.resend_api_key)

    def _ensure_configured(self) -> None:
        if self._configured:
            return
        if not self.available:
            raise RuntimeError("Resend is not configured (RESEND_API_KEY is empty)")
        resend.api_key = settings.resend_api_key
        # 10s bound: a stalled provider must not keep a worker busy long.
        resend.default_async_http_client = resend.HTTPXClient(timeout=10)
        self._configured = True

    async def send_async(
        self,
        *,
        from_email: str,
        to: list[str],
        subject: str,
        html: str,
        text: str | None = None,
        reply_to: str | None = None,
        tags: dict[str, str] | None = None,
        idempotency_key: str | None = None,
    ) -> dict:
        """Send one email and return the SDK result (contains ``id``)."""
        self._ensure_configured()
        params: dict = {
            "from": from_email,
            "to": to,
            "subject": subject,
            "html": html,
        }
        if text:
            params["text"] = text
        if reply_to:
            params["reply_to"] = reply_to
        if tags:
            # Resend expects a list of {name, value} objects, not a dict.
            params["tags"] = [{"name": k, "value": v} for k, v in tags.items()]
        options = None
        if idempotency_key:
            # The SDK sends this as the HTTP Idempotency-Key header; putting it
            # in params["headers"] would make it an email header instead.
            options = {"idempotency_key": idempotency_key}
        result = await resend.Emails.send_async(params, options=options)
        return dict(result) if not isinstance(result, dict) else result


def get_resend_client() -> ResendClient:
    """Dependency seam for tests."""
    return ResendClient()
