import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, Callable, Awaitable

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, text, delete
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

from app.models import LiveRate, ScrapeErrorLog, HistoricalRate
from app.core.database import async_session_factory
from app.core.config import settings

logger = logging.getLogger("spicikles.scraper")


async def scrape_with_retry(
    name: str,
    fn: Callable[[], Awaitable[dict]],
    max_retries: int = 3,
    base_delay_seconds: int = 60,
) -> dict:
    for attempt in range(1, max_retries + 1):
        try:
            result = await fn()
            if result.get("scrape_status") != "failed":
                return result
            logger.warning(f"{name} returned status=failed on attempt {attempt}/{max_retries}")
        except Exception as e:
            logger.error(f"{name} attempt {attempt}/{max_retries} failed: {e}")
        if attempt < max_retries:
            delay = base_delay_seconds * attempt
            logger.info(f"Retrying {name} in {delay}s...")
            await asyncio.sleep(delay)
    logger.error(f"{name} failed after {max_retries} attempts")
    return {"scrape_status": "failed", "name": name}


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
        source: Optional[str] = None,
        is_indicative: bool = False,
        max_price_per_kg: Optional[float] = None,
    ):
        effective_max = max_price_per_kg if max_price_per_kg is not None else price_per_kg
        effective_source = source or self.source_url

        await db.execute(
            text("""
                INSERT INTO live_rates (id, commodity, price_per_kg, max_price_per_kg, unit, source, is_indicative, scraped_at)
                VALUES (gen_random_uuid(), :commodity, :price, :max_price, :unit, :source, :indicative, NOW())
                ON CONFLICT (commodity) DO UPDATE SET
                    price_per_kg = EXCLUDED.price_per_kg,
                    max_price_per_kg = EXCLUDED.max_price_per_kg,
                    unit = EXCLUDED.unit,
                    source = EXCLUDED.source,
                    is_indicative = EXCLUDED.is_indicative,
                    scraped_at = EXCLUDED.scraped_at
            """),
            {
                "commodity": commodity,
                "price": price_per_kg,
                "max_price": effective_max,
                "unit": unit,
                "source": effective_source,
                "indicative": is_indicative,
            },
        )

        # Insert into historical rates
        today = datetime.now(timezone.utc).date()
        existing_hist = await db.execute(
            select(HistoricalRate).where(
                HistoricalRate.commodity == commodity,
                HistoricalRate.date == today,
            )
        )
        if not existing_hist.scalar_one_or_none():
            hist = HistoricalRate(
                commodity=commodity,
                price_per_kg=price_per_kg,
                date=today,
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
                    <p><strong>Time:</strong> {datetime.now(timezone.utc).isoformat()}</p>
                """,
            )
            response = sg.send(mail)
            logger.info(f"Alert email sent, status: {response.status_code}")
        except Exception as e:
            logger.error(f"Failed to send alert email: {e}")


async def cleanup_old_scrape_errors(db: AsyncSession, retention_days: int = 90):
    """Delete scrape_error_logs older than retention_days. Called daily during scrape."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)
    result = await db.execute(
        delete(ScrapeErrorLog).where(ScrapeErrorLog.occurred_at < cutoff)
    )
    if result.rowcount > 0:
        logger.info(f"Cleaned up {result.rowcount} scrape error logs older than {retention_days} days")
    await db.commit()
