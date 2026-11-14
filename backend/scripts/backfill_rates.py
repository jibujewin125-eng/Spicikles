"""Backfill the genuine historical daily prices used by the rate chart.

Every row comes from the same public sources the live scrapers use — nothing
is synthesised:

  * cardamom      Spices Board India auction archive (per-day mean across the
                  auctioneers of that day, the industry benchmark)
  * turmeric      KisanDeals dated history table
  * black pepper  KisanDeals dated history table

Rows inside the window are replaced for those commodities so each series has a
single provenance: the rows they replace came either from commoditymarketlive
.com, which now answers HTTP 403, or from an average that blended several
auction days. Dates outside the window are never touched.

Nutmeg is deliberately skipped: its source publishes one dated row inside the
window, so there is nothing genuine to backfill with.

Usage, from the ``backend`` directory:

    # Show what would be written, change nothing:
    python scripts/backfill_rates.py --dry-run

    # Write it:
    python scripts/backfill_rates.py

    # A different window (the chart asks for 30 days):
    python scripts/backfill_rates.py --days 30
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402
from sqlalchemy import delete, func, select  # noqa: E402

from app.core.database import async_session_factory, engine  # noqa: E402
from app.models import HistoricalRate  # noqa: E402
from app.scrapers import kisandeals  # noqa: E402
from app.scrapers.spices_board_scraper import (  # noqa: E402
    SMALL_CARDAMOM_URL,
    extract_archive_records,
)

logger = logging.getLogger("spicikles.backfill")

# `echo` follows DEBUG in app.core.database, and the engine re-arms its logger
# when it is constructed — so this has to run after the import above. This
# script's output is the report.
engine.echo = False
logging.getLogger("sqlalchemy.engine.Engine").setLevel(logging.WARNING)
logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

KISANDEALS_HISTORY = {
    "turmeric": "TURMERIC",
    "black_pepper": "BLACK-PEPPER",
}

History = list[tuple[date, float]]


def _cutoff(days: int) -> date:
    return (datetime.now(UTC) - timedelta(days=days)).date()


async def fetch_cardamom_history(client: httpx.AsyncClient, days: int) -> History:
    """Per-day mean of the Spices Board auction averages."""
    resp = await client.get(SMALL_CARDAMOM_URL, headers=kisandeals.HEADERS)
    resp.raise_for_status()
    records = extract_archive_records(resp.text)

    by_day: dict[str, list[float]] = {}
    for record in records:
        try:
            by_day.setdefault(str(record["auction_date"]), []).append(
                float(record["avgprice"])
            )
        except (KeyError, TypeError, ValueError):
            continue

    cutoff = _cutoff(days)
    series: History = []
    for day_text, prices in by_day.items():
        try:
            day = date.fromisoformat(day_text)
        except ValueError:
            continue
        if day >= cutoff:
            series.append((day, round(sum(prices) / len(prices), 2)))
    return sorted(series)


async def fetch_kisandeals_history(
    client: httpx.AsyncClient, slug: str, days: int
) -> History:
    resp = await client.get(kisandeals.url_for(slug), headers=kisandeals.HEADERS)
    resp.raise_for_status()
    cutoff = _cutoff(days)
    return [
        (day, price)
        for day, price in kisandeals.extract_history(resp.text)
        if day >= cutoff
    ]


async def collect(days: int) -> dict[str, History]:
    series: dict[str, History] = {}

    async with httpx.AsyncClient(timeout=45.0, follow_redirects=True) as client:
        try:
            series["cardamom"] = await fetch_cardamom_history(client, days)
        except Exception as e:  # noqa: BLE001 — one commodity's history
            # being unavailable must not stop the others from being
            # backfilled; the gap is reported and the run continues.
            logger.error(f"cardamom history unavailable: {e}")

        for commodity, slug in KISANDEALS_HISTORY.items():
            try:
                series[commodity] = await fetch_kisandeals_history(client, slug, days)
            except Exception as e:  # noqa: BLE001 — as above: the other
                # commodities still have history to write.
                logger.error(f"{commodity} history unavailable: {e}")

    return series


async def write_history(series: dict[str, History], days: int, dry_run: bool) -> None:
    cutoff = _cutoff(days)

    async with async_session_factory() as db:
        for commodity, rows in series.items():
            if not rows:
                logger.warning(
                    f"{commodity}: no rows fetched — existing data left untouched"
                )
                continue

            existing = await db.scalar(
                select(func.count())
                .select_from(HistoricalRate)
                .where(
                    HistoricalRate.commodity == commodity,
                    HistoricalRate.date >= cutoff,
                )
            )
            first, last = rows[0][0], rows[-1][0]
            action = "would replace" if dry_run else "replacing"
            logger.info(
                f"{commodity}: {action} {existing} row(s) in window with {len(rows)} "
                f"source row(s) ({first} -> {last})"
            )

            if dry_run:
                continue

            await db.execute(
                delete(HistoricalRate).where(
                    HistoricalRate.commodity == commodity,
                    HistoricalRate.date >= cutoff,
                )
            )
            for day, price in rows:
                db.add(
                    HistoricalRate(commodity=commodity, price_per_kg=price, date=day)
                )

        if dry_run:
            await db.rollback()
        else:
            await db.commit()


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--days", type=int, default=30, help="window size in days (default 30)"
    )
    parser.add_argument("--dry-run", action="store_true", help="report without writing")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    series = await collect(args.days)

    print(f"\nFetched genuine history for a {args.days}-day window (Rs./kg):")
    for commodity in ("cardamom", "turmeric", "black_pepper"):
        rows = series.get(commodity, [])
        if rows:
            print(
                f"  {commodity:<14} {len(rows):>2} rows   {rows[0][0]} -> {rows[-1][0]}   latest Rs.{rows[-1][1]}"
            )
        else:
            print(f"  {commodity:<14} no rows (existing data will be kept)")

    await write_history(series, args.days, args.dry_run)

    if args.dry_run:
        print("\nDry run — nothing written.")
    else:
        print("\nBackfill complete.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
