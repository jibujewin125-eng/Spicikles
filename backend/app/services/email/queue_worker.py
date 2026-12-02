"""Scheduler for the notification outbox.

Uses the already-installed APScheduler; no new infrastructure dependency.
``max_instances=1`` prevents overlapping batches on a single worker, and
``FOR UPDATE SKIP LOCKED`` in the processor prevents duplicates across workers.
A fresh scheduler is created per application lifespan so a process that runs
multiple event loops (the test suite) never reuses a loop-bound instance.
"""

import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.core.database import async_session_factory
from app.services.email.email_queue import process_outbox

logger = logging.getLogger("spicikles.email")

scheduler: AsyncIOScheduler | None = None


async def _process_batch() -> None:
    async with async_session_factory() as db:
        try:
            await process_outbox(db)
            await db.commit()
        except Exception:  # noqa: BLE001 — the scheduler must never die on a batch
            await db.rollback()
            logger.exception("Outbox batch failed")


def start_queue_worker() -> None:
    global scheduler
    if scheduler is not None and scheduler.running:
        return
    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        _process_batch,
        IntervalTrigger(seconds=30),
        id="email_outbox_processor",
        max_instances=1,
        replace_existing=True,
    )
    scheduler.start()
    logger.info("Notification outbox worker started")


def shutdown_queue_worker() -> None:
    global scheduler
    if scheduler is not None and scheduler.running:
        scheduler.shutdown(wait=False)
    scheduler = None
