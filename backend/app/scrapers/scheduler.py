import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from app.core.database import async_session_factory
from app.services.scraper_service import check_data_freshness, scrape_with_retry

logger = logging.getLogger("spicikles.scheduler")
scheduler = AsyncIOScheduler()

# Guards against two scrape rounds running at once — see daily_scrape().
_scrape_lock = asyncio.Lock()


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
    """Run every commodity scraper once.

    The startup scrape (backend/app/main.py) and this scheduled job can fire
    at the same moment: the scheduler is started BEFORE the startup task is
    created, so a process that boots close to 06:00 or 18:00 IST would run
    two identical scrape rounds against the same origins at once. APScheduler's
    ``max_instances`` cannot see the startup task — it is a plain asyncio
    task, not an APScheduler job — so the guard has to live here.

    Two rounds at once mean two simultaneous requests to every source from
    one IP (an anti-bot trigger), two database sessions writing the same
    rows, and twice the parsing load on a 0.1-CPU instance.

    The second run is SKIPPED rather than queued: waiting for the first to
    finish and then scraping again would only repeat the work.
    """
    if _scrape_lock.locked():
        logger.warning(
            "A scrape run is already in progress — skipping this run to avoid "
            "scraping the same sources twice at once"
        )
        return {"scrape_status": "skipped", "reason": "already_running"}

    async with _scrape_lock:
        return await _run_daily_scrape()


async def _run_daily_scrape():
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

    # APScheduler's default misfire_grace_time is ONE SECOND: a job that
    # fires even slightly late is marked MISSED and never runs again. On a
    # 0.1-CPU instance where every HTML parse blocks the event loop for
    # tenths of a second (and a scrape can block it for minutes), a cron
    # trigger is routinely missed by more than a second — the 06:00/18:00 IST
    # scrape would silently not happen. Ten minutes of grace turns a late
    # wake-up into a run instead of a silent skip.
    #
    # coalesce=True folds several missed runs into one, and max_instances=1
    # keeps APScheduler from starting a second run of its own while one is
    # still going.
    scheduler.add_job(
        daily_scrape,
        CronTrigger(hour="6,18", minute=0, timezone="Asia/Kolkata"),
        id="daily_scrape",
        replace_existing=True,
        misfire_grace_time=600,
        coalesce=True,
        max_instances=1,
    )

    scheduler.add_job(
        hourly_health_check,
        IntervalTrigger(hours=1),
        id="hourly_health_check",
        replace_existing=True,
        misfire_grace_time=600,
        coalesce=True,
        max_instances=1,
    )

    scheduler.start()
    logger.info(
        "Scheduler started — daily scrape at 06:00/18:00 IST, hourly health check"
    )
