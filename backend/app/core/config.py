import logging
import secrets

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
