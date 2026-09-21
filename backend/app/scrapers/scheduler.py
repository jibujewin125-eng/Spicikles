import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.database import async_session_factory
from app.services.scraper_service import scrape_with_retry

logger = logging.getLogger("spicikles.scheduler")
scheduler = AsyncIOScheduler()


async def scrape_spices_board():
    from app.scrapers.spices_board_scraper import run_spices_board_scrape
    return await run_spices_board_scrape()


async def scrape_black_pepper():
    from app.scrapers.ipsta import IpstaScraper
    scraper = IpstaScraper()
    async with async_session_factory() as db:
        return await scraper.run(db)


async def scrape_turmeric():
    from app.scrapers.turmeric_scraper import TurmericScraper
    scraper = TurmericScraper()
    async with async_session_factory() as db:
        return await scraper.run(db)


async def scrape_nutmeg():
    from app.scrapers.nutmeg_scraper import NutmegScraper
    scraper = NutmegScraper()
    async with async_session_factory() as db:
        return await scraper.run(db)


async def daily_scrape():
    logger.info("Starting daily scrape run")

    scrapers = [
        ("spices_board", scrape_spices_board),
        ("black_pepper", scrape_black_pepper),
        ("turmeric", scrape_turmeric),
        ("nutmeg", scrape_nutmeg),
    ]

    # Run all scrapers in parallel with retry
    tasks = [
        scrape_with_retry(name, fn)
        for name, fn in scrapers
    ]
    results = await asyncio.gather(*tasks)

    for name, result in zip([n for n, _ in scrapers], results):
        status = result.get("scrape_status", "unknown")
        if status == "failed":
            logger.error(f"{name} scrape failed after retries — sending alert")
        else:
            logger.info(f"{name} scrape completed with status={status}")

    # Clear Redis cache so /rates/live returns fresh data
    try:
        from app.core.redis import get_redis
        redis_conn = await get_redis()
        if redis_conn:
            await redis_conn.delete("live_rates")
            logger.info("Cleared live_rates cache")
    except Exception as e:
        logger.warning(f"Failed to clear Redis cache: {e}")

    # Cleanup old scrape error logs (90-day retention)
    try:
        from app.services.scraper_service import cleanup_old_scrape_errors
        async with async_session_factory() as db:
            await cleanup_old_scrape_errors(db, retention_days=90)
    except Exception as e:
        logger.warning(f"Failed to cleanup old scrape errors: {e}")

    logger.info("Daily scrape run completed")


def start_scheduler():
    if scheduler.running:
        return
    # Run every 12 hours: 06:00 and 18:00 IST
    scheduler.add_job(
        daily_scrape,
        CronTrigger(hour="6,18", minute=0, timezone="Asia/Kolkata"),
        id="daily_scrape",
        replace_existing=True,
    )
    # PAYMENT_GATE_REMOVED — monthly_token_reset job removed
    scheduler.start()
    logger.info("Scheduler started — daily scrape at 06:00 and 18:00 IST")
