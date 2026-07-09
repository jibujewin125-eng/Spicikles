import logging
from datetime import datetime, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import update

from app.core.database import async_session_factory
from app.core.config import settings
from app.models import User

logger = logging.getLogger("ispice.scheduler")
scheduler = AsyncIOScheduler()


async def scrape_spices_board():
    try:
        from app.scrapers.spices_board_scraper import run_spices_board_scrape
        await run_spices_board_scrape()
    except ImportError:
        logger.info("Spices Board scraper not available — skipping")
    except Exception as e:
        logger.error(f"Spices Board scrape failed: {e}")


async def scrape_black_pepper():
    from app.scrapers.ipsta import IpstaScraper
    scraper = IpstaScraper()
    async with async_session_factory() as db:
        await scraper.run(db)


async def scrape_turmeric():
    from app.scrapers.turmeric_scraper import TurmericScraper
    scraper = TurmericScraper()
    async with async_session_factory() as db:
        await scraper.run(db)


async def scrape_nutmeg():
    from app.scrapers.nutmeg_scraper import NutmegScraper
    scraper = NutmegScraper()
    async with async_session_factory() as db:
        await scraper.run(db)


async def daily_scrape():
    logger.info("Starting daily scrape run")
    await scrape_spices_board()
    await scrape_black_pepper()
    await scrape_turmeric()
    await scrape_nutmeg()
    logger.info("Daily scrape run completed")


async def monthly_token_reset():
    async with async_session_factory() as db:
        stmt = (
            update(User)
            .where(User.tier == "free")
            .values(tokens_remaining=settings.free_tokens_per_month)
        )
        await db.execute(stmt)
        await db.commit()
        logger.info("Monthly token reset complete for all free users")


def start_scheduler():
    if scheduler.running:
        return
    scheduler.add_job(
        daily_scrape,
        CronTrigger(hour=6, minute=0, timezone="Asia/Kolkata"),
        id="daily_scrape",
        replace_existing=True,
    )
    scheduler.add_job(
        monthly_token_reset,
        CronTrigger(day=1, hour=0, minute=0, timezone="Asia/Kolkata"),
        id="monthly_token_reset",
        replace_existing=True,
    )
    if not scheduler.running:
        scheduler.start()
        logger.info("Scheduler started — daily scrape at 06:00 IST, monthly token reset")
