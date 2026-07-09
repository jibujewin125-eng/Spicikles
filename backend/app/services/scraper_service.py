import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, delete
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

from app.models import LiveRate, ScrapeErrorLog, HistoricalRate
from app.core.database import async_session_factory
from app.core.config import settings

logger = logging.getLogger("ispice.scraper")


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
    ):
        await db.execute(
            delete(LiveRate).where(LiveRate.commodity == commodity)
        )

        rate = LiveRate(
            commodity=commodity,
            price_per_kg=price_per_kg,
            unit=unit,
            source=source or self.source_url,
            is_indicative=is_indicative,
        )
        db.add(rate)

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
                subject=f"[I Spice Alert] Scrape Failed: {self.source_name}",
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
