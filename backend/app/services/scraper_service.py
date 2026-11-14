import asyncio
import enum
import logging
import time
from collections.abc import Awaitable, Callable
from datetime import UTC, date, datetime, timedelta

import httpx
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail
from sqlalchemy import delete, desc, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import async_session_factory
from app.models import HistoricalRate, LiveRate, ScrapeErrorLog

logger = logging.getLogger("spicikles.scraper")


class CircuitState(enum.Enum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


class CircuitBreaker:
    """Circuit breaker for scraper fault tolerance.

    States:
    - CLOSED: Normal operation. Failures counted.
    - OPEN: Too many failures. All calls rejected immediately.
    - HALF_OPEN: After reset_timeout, one probe call allowed.
    """

    def __init__(
        self,
        failure_threshold: int = 5,
        reset_timeout: float = 300.0,
        half_open_max_calls: int = 1,
    ):
        self.failure_threshold = failure_threshold
        self.reset_timeout = reset_timeout
        self.half_open_max_calls = half_open_max_calls
        self._state = CircuitState.CLOSED
        self._failure_count = 0
        self._success_count = 0
        self._last_failure_time: float = 0
        self._half_open_calls = 0

    @property
    def state(self) -> CircuitState:
        if (
            self._state == CircuitState.OPEN
            and time.monotonic() - self._last_failure_time >= self.reset_timeout
        ):
            self._state = CircuitState.HALF_OPEN
            self._half_open_calls = 0
        return self._state

    def allow_request(self) -> bool:
        current_state = self.state
        if current_state == CircuitState.CLOSED:
            return True
        if current_state == CircuitState.HALF_OPEN:
            if self._half_open_calls < self.half_open_max_calls:
                self._half_open_calls += 1
                return True
            return False
        return False

    def record_success(self):
        if self._state == CircuitState.HALF_OPEN:
            self._state = CircuitState.CLOSED
            self._failure_count = 0
            logger.info("Circuit breaker: HALF_OPEN -> CLOSED (success)")
        elif self._state == CircuitState.CLOSED:
            self._failure_count = max(0, self._failure_count - 1)

    def record_failure(self):
        self._failure_count += 1
        self._last_failure_time = time.monotonic()
        if self._failure_count >= self.failure_threshold:
            self._state = CircuitState.OPEN
            logger.warning(
                f"Circuit breaker: CLOSED -> OPEN "
                f"(failures={self._failure_count}, threshold={self.failure_threshold})"
            )

    def reset(self):
        self._state = CircuitState.CLOSED
        self._failure_count = 0
        self._success_count = 0

    def to_dict(self) -> dict:
        return {
            "state": self.state.value,
            "failure_count": self._failure_count,
            "failure_threshold": self.failure_threshold,
            "reset_timeout": self.reset_timeout,
            "last_failure_at": (
                datetime.fromtimestamp(self._last_failure_time, tz=UTC).isoformat()
                if self._last_failure_time
                else None
            ),
        }


# Per-scraper circuit breakers
_circuit_breakers: dict[str, CircuitBreaker] = {}

# Per-scraper health tracking
_scraper_health: dict[str, dict] = {}


def get_circuit_breaker(name: str) -> CircuitBreaker:
    if name not in _circuit_breakers:
        _circuit_breakers[name] = CircuitBreaker()
    return _circuit_breakers[name]


def get_scraper_health(name: str) -> dict:
    if name not in _scraper_health:
        _scraper_health[name] = {
            "last_success_at": None,
            "last_failure_at": None,
            "last_status": None,
            "consecutive_failures": 0,
            "total_successes": 0,
            "total_failures": 0,
        }
    return _scraper_health[name]


def record_scrape_result(
    name: str, success: bool, duration_ms: float, status: str | None = None
):
    health = get_scraper_health(name)
    now = datetime.now(UTC)
    health["last_status"] = status
    if success:
        health["last_success_at"] = now.isoformat()
        health["consecutive_failures"] = 0
        health["total_successes"] += 1
        get_circuit_breaker(name).record_success()
    else:
        health["last_failure_at"] = now.isoformat()
        health["consecutive_failures"] += 1
        health["total_failures"] += 1
        get_circuit_breaker(name).record_failure()


def is_permanent_http_error(exc: BaseException) -> bool:
    """Whether a failed fetch cannot succeed by trying again.

    A 4xx other than 408 (Request Timeout) and 429 (Too Many Requests) is
    the server refusing the request: an origin that blocks this IP
    (kisandeals.com answers HTTP 403 to Render's datacenter egress), a path
    that no longer exists, a resource that is not published. Asking again
    cannot change the answer, so retrying only burns the scrape budget —
    three attempts with 60 s and 120 s of backoff hold the event loop for
    three minutes per commodity, on a 0.1-CPU instance whose API traffic
    shares that loop.

    408 and 429 are the exceptions: the server explicitly asked us to come
    back later, so those ARE worth retrying.
    """
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        return 400 <= status < 500 and status not in (408, 429)
    return False


async def scrape_with_retry(
    name: str,
    fn: Callable[[], Awaitable[dict]],
    max_retries: int = 3,
    base_delay_seconds: float = 60.0,
) -> dict:
    """Scrape with exponential backoff and circuit breaker integration."""
    cb = get_circuit_breaker(name)

    if not cb.allow_request():
        logger.warning(f"{name}: Circuit breaker OPEN — skipping scrape")
        return {
            "scrape_status": "failed",
            "name": name,
            "reason": "circuit_breaker_open",
        }

    start = time.monotonic()
    attempts_made = 0
    for attempt in range(1, max_retries + 1):
        attempts_made = attempt
        try:
            result = await fn()
            status = result.get("scrape_status")
            # "partial" means every source was reachable but none of them
            # carried a price — the spices board scraper sets it when the
            # archive JSON, the table fallback and the commoditymarketlive
            # fallback all come up empty. It is a FAILURE: recorded as a
            # success it was never retried, the health endpoint showed green,
            # and the rate went stale with nobody noticing.
            #
            # "no_new_data" is the opposite case, and it is a SUCCESS: the
            # source was reached and answered, it simply had nothing new to
            # publish. The last known rate stays in force. Treating it as a
            # failure produced a false alert, a stale badge and three
            # pointless retries every time a publisher skipped a day.
            if status not in ("failed", "partial"):
                duration_ms = (time.monotonic() - start) * 1000
                record_scrape_result(name, True, duration_ms, status)
                result["duration_ms"] = round(duration_ms, 1)
                return result
            logger.warning(
                f"{name} returned status={status} on attempt {attempt}/{max_retries}"
            )
            # The scraper already decided the failure cannot be fixed by
            # asking again (a blocked origin, a permanent 4xx). Stop here
            # instead of waiting out the backoff for an answer that will
            # not change.
            if result.get("permanent"):
                logger.warning(
                    f"{name} failed permanently ({result.get('error')}) — not retrying"
                )
                break
        except Exception as e:  # noqa: BLE001 — any retry-level failure (timeout,
            # network, server error, parse) must not abort the retry loop.
            logger.error(f"{name} attempt {attempt}/{max_retries} failed: {e}")
            if is_permanent_http_error(e):
                logger.warning(f"{name} failed permanently ({e}) — not retrying")
                break
        if attempt < max_retries:
            delay = base_delay_seconds * (2 ** (attempt - 1))
            logger.info(f"Retrying {name} in {delay:.0f}s...")
            await asyncio.sleep(delay)

    duration_ms = (time.monotonic() - start) * 1000
    record_scrape_result(name, False, duration_ms, "failed")
    logger.error(
        f"{name} failed after {attempts_made} attempt(s) ({duration_ms:.0f}ms)"
    )
    return {
        "scrape_status": "failed",
        "name": name,
        "duration_ms": round(duration_ms, 1),
    }


def _coerce_auction_date(value: date | str | None) -> date | None:
    """Coerce a scraper-supplied auction date to ``datetime.date``.

    asyncpg binds PostgreSQL DATE columns through its binary codec, which
    encodes by calling ``obj.toordinal()`` on the received object
    (asyncpg/pgproto/codecs/datetime.pyx). A parser that hands us a string
    such as "2026-11-07" therefore aborts the INSERT with AttributeError —
    wrapped by SQLAlchemy as DBAPIError — instead of a legible type error.

    Scrapers parse dates out of HTML/JSON, so strings are expected; the
    conversion lives here because ``upsert_live_rate`` is the single
    insertion point every scraper shares.
    """
    if value is None:
        return None
    if isinstance(value, datetime):
        # `datetime` is a subclass of `date`; its time-of-day must be dropped.
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        try:
            return date.fromisoformat(value.strip())
        except ValueError as exc:
            raise TypeError(
                f"auction_date is not a valid ISO date string: {value!r}"
            ) from exc
    raise TypeError(
        f"auction_date must be a date, datetime, or ISO date string, "
        f"got {type(value).__name__}"
    )


class BaseScraper:
    source_name: str = ""
    source_url: str = ""

    async def run(self) -> dict:
        raise NotImplementedError

    async def upsert_live_rate(
        self,
        db: AsyncSession,
        commodity: str,
        price_per_kg: float,
        unit: str = "kg",
        source: str | None = None,
        is_indicative: bool = False,
        max_price_per_kg: float | None = None,
        auction_date: date | str | None = None,
    ):
        effective_max = (
            max_price_per_kg if max_price_per_kg is not None else price_per_kg
        )
        effective_source = source or self.source_url
        effective_auction_date = (
            _coerce_auction_date(auction_date) or datetime.now(UTC).date()
        )

        await db.execute(
            text("""
                INSERT INTO live_rates (id, commodity, price_per_kg, max_price_per_kg, unit, source, is_indicative, scraped_at, auction_date)
                VALUES (gen_random_uuid(), :commodity, :price, :max_price, :unit, :source, :indicative, NOW(), :auction_date)
                ON CONFLICT (commodity) DO UPDATE SET
                    price_per_kg = EXCLUDED.price_per_kg,
                    max_price_per_kg = EXCLUDED.max_price_per_kg,
                    unit = EXCLUDED.unit,
                    source = EXCLUDED.source,
                    is_indicative = EXCLUDED.is_indicative,
                    scraped_at = EXCLUDED.scraped_at,
                    auction_date = EXCLUDED.auction_date
            """),
            {
                "commodity": commodity,
                "price": price_per_kg,
                "max_price": effective_max,
                "unit": unit,
                "source": effective_source,
                "indicative": is_indicative,
                "auction_date": effective_auction_date,
            },
        )

        hist_date = effective_auction_date
        existing_hist = await db.execute(
            select(HistoricalRate).where(
                HistoricalRate.commodity == commodity,
                HistoricalRate.date == hist_date,
            )
        )
        if not existing_hist.scalar_one_or_none():
            hist = HistoricalRate(
                commodity=commodity,
                price_per_kg=price_per_kg,
                date=hist_date,
            )
            db.add(hist)

    async def log_error(self, db: AsyncSession, error_type: str, message: str):
        err = ScrapeErrorLog(
            source_name=self.source_name,
            error_type=error_type,
            raw_message=message,
        )
        db.add(err)

    async def set_last_known_indicative(self, db: AsyncSession, commodity: str):
        last = await db.execute(
            select(LiveRate)
            .where(LiveRate.commodity == commodity)
            .order_by(desc(LiveRate.scraped_at))
            .limit(1)
        )
        last_rate = last.scalar_one_or_none()
        if last_rate:
            last_rate.is_indicative = True

    async def refresh_last_known(self, db: AsyncSession, commodity: str) -> bool:
        """Keep the last known rate in force when the source had no new data.

        The source was reached and answered; it simply had nothing new to
        publish. That is not a failure, and it must not be recorded as
        one. The stored rate stays and the row is touched so the
        freshness check knows the source was reached.

        The rate is NOT marked indicative: we are in sync with the source,
        which is what `is_indicative` means everywhere else in the
        platform. The age of the price is carried by its market date,
        which the interface shows.

        Returns True when a stored rate was found and kept, False when
        there is nothing to keep - which is a real problem, because it
        means the commodity has never had a price.
        """
        last = await db.execute(select(LiveRate).where(LiveRate.commodity == commodity))
        last_rate = last.scalar_one_or_none()
        if not last_rate:
            return False
        last_rate.scraped_at = datetime.now(UTC)
        await db.commit()
        return True

    async def send_alert_email(self, error_type: str, message: str):
        if not settings.sendgrid_api_key or not settings.alert_email_to:
            logger.warning("SendGrid not configured, skipping email alert")
            return
        try:
            sg = SendGridAPIClient(settings.sendgrid_api_key)
            mail = Mail(
                from_email=settings.alert_email_from,
                to_emails=settings.alert_email_to,
                subject=f"[Spicikles Alert] Scrape Failed: {self.source_name}",
                html_content=f"""
                    <h3>Scrape Failure Alert</h3>
                    <p><strong>Source:</strong> {self.source_name}</p>
                    <p><strong>URL:</strong> {self.source_url}</p>
                    <p><strong>Error Type:</strong> {error_type}</p>
                    <p><strong>Message:</strong> {message}</p>
                    <p><strong>Time:</strong> {datetime.now(UTC).isoformat()}</p>
                """,
            )
            response = sg.send(mail)
            logger.info(f"Alert email sent, status: {response.status_code}")
        except Exception as e:  # noqa: BLE001 — SendGrid alert best-effort:
            # any failure mode is non-critical (log only, don't abort pipeline).
            logger.error(f"Failed to send alert email: {e}")


async def cleanup_old_scrape_errors(db: AsyncSession, retention_days: int = 90):
    """Delete scrape_error_logs older than retention_days."""
    cutoff = datetime.now(UTC) - timedelta(days=retention_days)
    result = await db.execute(
        delete(ScrapeErrorLog).where(ScrapeErrorLog.occurred_at < cutoff)
    )
    if result.rowcount > 0:
        logger.info(
            f"Cleaned up {result.rowcount} scrape error logs older than {retention_days} days"
        )
    await db.commit()


async def check_data_freshness() -> dict:
    """Check if scraped data is stale (>24h old). Returns freshness status per commodity."""
    stale_threshold = datetime.now(UTC) - timedelta(hours=24)
    freshness = {}

    async with async_session_factory() as db:
        result = await db.execute(
            select(LiveRate.commodity, LiveRate.scraped_at, LiveRate.is_indicative)
        )
        for row in result.all():
            commodity = row.commodity
            scraped_at = row.scraped_at
            is_indicative = row.is_indicative

            if scraped_at is None:
                freshness[commodity] = {
                    "status": "no_data",
                    "scraped_at": None,
                    "is_stale": True,
                }
            elif scraped_at < stale_threshold:
                freshness[commodity] = {
                    "status": "stale",
                    "scraped_at": scraped_at.isoformat(),
                    "hours_since": round(
                        (datetime.now(UTC) - scraped_at).total_seconds() / 3600, 1
                    ),
                    "is_stale": True,
                }
                if not is_indicative:
                    await db.execute(
                        text(
                            "UPDATE live_rates SET is_indicative = true WHERE commodity = :c"
                        ),
                        {"c": commodity},
                    )
                    logger.warning(
                        f"Commodity {commodity} is stale — marked as indicative"
                    )
            else:
                freshness[commodity] = {
                    "status": "fresh",
                    "scraped_at": scraped_at.isoformat(),
                    "hours_since": round(
                        (datetime.now(UTC) - scraped_at).total_seconds() / 3600, 1
                    ),
                    "is_stale": False,
                }

        await db.commit()

    return freshness


def get_all_scrapers_health() -> dict:
    """Return health status for all known scrapers."""
    health = {}
    for name in ["spices_board", "black_pepper", "turmeric", "nutmeg"]:
        h = get_scraper_health(name)
        cb = get_circuit_breaker(name)
        health[name] = {
            **h,
            "circuit_breaker": cb.to_dict(),
        }
    return health
