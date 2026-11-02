import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from app.core.database import async_session_factory
from app.services.scraper_service import check_data_freshness, scrape_with_retry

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

    tasks = [scrape_with_retry(name, fn) for name, fn in scrapers]
    results = await asyncio.gather(*tasks)

    for name, result in zip([n for n, _ in scrapers], results, strict=False):
        status = result.get("scrape_status", "unknown")
        duration = result.get("duration_ms", 0)
        if status == "failed":
            logger.error(f"{name} scrape failed after retries ({duration:.0f}ms)")
        else:
            logger.info(f"{name} scrape completed status={status} ({duration:.0f}ms)")

    try:
        from app.core.redis import get_redis

        redis_conn = await get_redis()
        if redis_conn:
            await redis_conn.delete("live_rates")
            logger.info("Cleared live_rates cache")
    except Exception as e:  # noqa: BLE001 — redis is best-effort; failure must not
        # stop the scrape pipeline.
        logger.warning(f"Failed to clear Redis cache: {e}")

    try:
        from app.services.scraper_service import cleanup_old_scrape_errors

        async with async_session_factory() as db:
            await cleanup_old_scrape_errors(db, retention_days=90)
    except Exception as e:  # noqa: BLE001 — cleanup is best-effort; failure must
        # not crash the pipeline.
        logger.warning(f"Failed to cleanup old scrape errors: {e}")

    logger.info("Daily scrape run completed")


async def hourly_health_check():
    """Hourly job: check data freshness and log health status."""
    try:
        freshness = await check_data_freshness()
        stale = [c for c, f in freshness.items() if f.get("is_stale")]
        if stale:
            logger.warning(f"Stale commodities detected: {stale}")
        else:
            logger.info("All commodities have fresh data")
    except Exception as e:  # noqa: BLE001 — health check must not crash; any
        # failure mode is surfaced in the log only.
        logger.error(f"Health check failed: {e}")


def start_scheduler():
    if scheduler.running:
        return

    scheduler.add_job(
        daily_scrape,
        CronTrigger(hour="6,18", minute=0, timezone="Asia/Kolkata"),
        id="daily_scrape",
        replace_existing=True,
    )

    scheduler.add_job(
        hourly_health_check,
        IntervalTrigger(hours=1),
        id="hourly_health_check",
        replace_existing=True,
    )

    scheduler.start()
    logger.info(
        "Scheduler started — daily scrape at 06:00/18:00 IST, hourly health check"
    )
