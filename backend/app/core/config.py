import logging
import secrets
from urllib.parse import urlparse

from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)

_DEFAULT_SECRET = "change-this-to-a-random-256-bit-secret"


class Settings(BaseSettings):
    database_url: str = (
        "postgresql+asyncpg://spicikles:spicikles_pass@localhost:5432/spicikles"
    )
    redis_url: str = "redis://localhost:6379/0"

    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    # PAYMENT_GATE_REMOVED — Razorpay settings removed on 2026-07-24
    # To reinstate payments, add these fields back:
    # razorpay_key_id: str = ""
    # razorpay_key_secret: str = ""
    # razorpay_webhook_secret: str = ""
    # razorpay_premium_plan_id: str = ""
    # premium_price_monthly_inr: int = 299
    # free_tokens_per_month: int = 2

    sendgrid_api_key: str = ""
    alert_email_from: str = "alerts@spicikles.com"
    alert_email_to: str = "admin@spicikles.com"

    # Transactional email for password resets. The API key is a backend-only
    # secret: it is never sent to the browser and never written to a log.
    resend_api_key: str = ""
    email_from: str = "onboarding@resend.dev"
    email_support: str = "support@yourdomain.com"
    email_contact: str = "contact@yourdomain.com"
    email_security: str = "security@yourdomain.com"
    frontend_base_url: str = ""
    password_reset_ttl_minutes: int = 20
    password_reset_locale: str = "en"

    # Resend webhook verification (Svix signature)
    resend_webhook_secret: str = ""

    # Web Push (VAPID) — backend-only secrets
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@yourdomain.com"

    # Email queue configuration
    email_queue_batch_size: int = 10
    email_queue_max_retries: int = 3
    email_queue_base_delay_seconds: int = 60

    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"
    app_name: str = "Spicikles"
    debug: bool = False

    openrouter_api_key: str = ""

    transport_base_rate_per_km: int = 8
    upload_dir: str = "uploads"

    supabase_url: str = ""
    supabase_service_key: str = ""

    @property
    def password_reset_base_url(self) -> str:
        """Trusted frontend origin used to build reset links.

        ``FRONTEND_BASE_URL`` is canonical; the older ``FRONTEND_URL`` remains
        a fallback so existing deployments do not break. An attacker-controlled
        value here would turn a reset email into an open redirect / token
        theft link, so refuse anything but an absolute http(s) origin without
        embedded credentials.
        """
        raw = (self.frontend_base_url or self.frontend_url).strip().rstrip("/")
        parsed = urlparse(raw)
        if (
            parsed.scheme not in ("http", "https")
            or not parsed.netloc
            or parsed.username
            or parsed.password
            or parsed.fragment
        ):
            raise RuntimeError(
                "FRONTEND_BASE_URL must be an absolute http(s) URL with no "
                "credentials or fragment"
            )
        if not self.debug and parsed.hostname in ("localhost", "127.0.0.1", "::1"):
            logger.warning(
                "FRONTEND_BASE_URL is a loopback address while DEBUG=false; "
                "password reset links will point at localhost"
            )
        return f"{parsed.scheme}://{parsed.netloc}{parsed.path.rstrip('/')}"

    @property
    def cors_origin_list(self) -> list[str]:
        """Parsed CORS origins, normalized for exact-match comparisons.

        A browser serializes the ``Origin`` header as ``scheme://host[:port]``
        with NO trailing slash, so a configured origin that ends in ``/``
        never matches a real request. Both consumers of this list compare
        the header literally, and both fail in a way that is invisible in
        the REST layer:

        * Socket.IO answers HTTP 400 with "<origin> is not an accepted
          origin." — the real-time channel dies while REST keeps working,
          because a same-origin proxied GET carries no ``Origin`` header
          while the polling POST and the WebSocket upgrade both do.
        * Starlette's CORSMiddleware silently omits
          ``Access-Control-Allow-Origin``, so the browser blocks the
          response with a generic CORS error.

        Stripping trailing slashes and surrounding whitespace here means a
        dashboard variable typed with a stray "/" cannot take the socket
        down. Empty entries are dropped so an unset variable yields an
        empty list rather than a list containing "".
        """
        origins: list[str] = []
        for raw in self.cors_origins.split(","):
            origin = raw.strip().rstrip("/")
            if origin:
                origins.append(origin)
        return origins

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

    def validate_jwt_secret(self):
        secret = self.jwt_secret_key
        if not secret or secret == _DEFAULT_SECRET:
            if self.debug:
                secret = secrets.token_hex(32)
                self.jwt_secret_key = secret
                logger.warning(
                    "SECURITY: JWT_SECRET_KEY was default/empty — auto-generated a random secret for this session. Set JWT_SECRET_KEY in .env for persistence."
                )
            else:
                raise RuntimeError(
                    "JWT_SECRET_KEY is not set. Generate one with:\n"
                    '  python -c "import secrets; print(secrets.token_hex(32))"\n'
                    "Then add it to backend/.env as JWT_SECRET_KEY=<generated_value>"
                )


settings = Settings()
settings.validate_jwt_secret()
