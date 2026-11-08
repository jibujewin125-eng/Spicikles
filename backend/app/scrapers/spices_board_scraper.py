import asyncio
import json
import logging
import re
from datetime import UTC, date, datetime

import httpx
from bs4 import BeautifulSoup

from app.core.database import async_session_factory
from app.services.scraper_service import BaseScraper

logger = logging.getLogger("spicikles.scraper.spices_board")

SMALL_CARDAMOM_URL = (
    "https://www.indianspices.com/marketing/price/domestic/daily-price-small.html"
)
LARGE_CARDAMOM_URL = (
    "https://www.indianspices.com/marketing/price/domestic/daily-price-large.html"
)

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)

# The archive page embeds its full auction history inline as JSON objects:
#   {"id":"5898","auctioneer":"RNS SPICES","auction_date":"2026-10-17",
#    "no_of_lots":"380","total_qty_arrived":"117852.2","qty_sold":"109824",
#    "maxprice":"3734.00","avgprice":"3056.77","minprice":"2602.00"}
#
# This is the price authority for small cardamom. The visible table only shows
# the ten most recent auction rows, which can span several days — averaging it
# produced a five-day blend that was reported as a single live rate.
#
# The gap is bounded so a malformed record cannot swallow the ones after it.
ARCHIVE_RECORD_RE = re.compile(r'\{"id":"\d+","auctioneer":.{0,600}?\}', re.DOTALL)

TABLE_DATE_FORMAT = "%d-%b-%Y"


def extract_archive_records(html: str) -> list[dict]:
    """Every embedded auction record on the Spices Board archive page."""
    records = []
    for raw in ARCHIVE_RECORD_RE.findall(html):
        try:
            record = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if record.get("auction_date"):
            records.append(record)
    return records


def _mean(pairs: list[tuple[float, float]]) -> tuple[float, float]:
    count = len(pairs)
    return (
        round(sum(avg for avg, _ in pairs) / count, 2),
        round(sum(max_price for _, max_price in pairs) / count, 2),
    )


def latest_auction_day_prices(records: list[dict]) -> tuple[str, float, float] | None:
    """Mean (avg, max) ₹/kg across the auctioneers of the most recent day.

    Returns ``(auction_date, avg_price, max_price)`` or None when nothing parses.
    """
    by_day: dict[str, list[tuple[float, float]]] = {}
    for record in records:
        try:
            avg_price = float(record["avgprice"])
            max_price = float(record["maxprice"])
        except (KeyError, TypeError, ValueError):
            continue
        by_day.setdefault(str(record["auction_date"]), []).append(
            (avg_price, max_price)
        )

    if not by_day:
        return None

    latest = max(by_day)
    avg_price, max_price = _mean(by_day[latest])
    return latest, avg_price, max_price


def latest_table_day_prices(soup: BeautifulSoup) -> tuple[str, float, float] | None:
    """Fallback for when the JSON archive is absent: the newest table day only.

    The table's columns are
    ``Sno | Date | Auctioneer | Lots | Qty Arrived | Qty Sold | Max | Min | Avg``
    — the average is the *last* column. The historical implementation read
    index 7, which is MinPrice, and published the mean of the minimum prices as
    the cardamom rate.
    """
    tables = soup.find_all("table")
    if len(tables) < 2:
        return None

    by_day: dict[datetime, list[tuple[float, float]]] = {}
    for row in tables[1].find_all("tr")[1:]:
        cols = row.find_all("td")
        if len(cols) < 9:
            continue
        try:
            day = datetime.strptime(cols[1].get_text(strip=True), TABLE_DATE_FORMAT)  # noqa: DTZ007
            max_price = float(cols[6].get_text(strip=True).replace(",", ""))
            avg_price = float(cols[8].get_text(strip=True).replace(",", ""))
        except (ValueError, TypeError):
            continue
        by_day.setdefault(day, []).append((avg_price, max_price))

    if not by_day:
        return None

    latest = max(by_day)
    avg_price, max_price = _mean(by_day[latest])
    return latest.date().isoformat(), avg_price, max_price


class SpicesBoardScraper(BaseScraper):
    source_name = "Spices Board India"
    source_url = SMALL_CARDAMOM_URL

    async def run(self) -> dict:
        result = {
            "source_url": self.source_url,
            "scrape_status": "failed",
            "timestamp": datetime.now(UTC).isoformat(),
            "commodities_found": [],
        }

        async with async_session_factory() as db:
            try:
                async with httpx.AsyncClient(
                    timeout=15.0, follow_redirects=True
                ) as client:
                    response = await client.get(
                        SMALL_CARDAMOM_URL,
                        headers={"User-Agent": USER_AGENT},
                    )
                    response.raise_for_status()

                soup = BeautifulSoup(response.text, "lxml")

                # Prefer the archive: the latest auction day, not a blend.
                day_prices = latest_auction_day_prices(
                    extract_archive_records(response.text)
                )
                if day_prices is None:
                    logger.warning(
                        "Small Cardamom archive JSON missing — falling back to table"
                    )
                    day_prices = latest_table_day_prices(soup)

                if day_prices is not None:
                    auction_date, avg_price, max_price = day_prices
                    if isinstance(auction_date, str):
                        # asyncpg binds a PostgreSQL `date` column only from a
                        # Python `date`/`datetime` — both parsers above return
                        # ISO strings. Passing one verbatim raised DataError
                        # ('str' object has no attribute 'toordinal'), aborted
                        # the INSERT, and left cardamom stale/indicative even
                        # though the prices themselves parsed correctly.
                        auction_date = date.fromisoformat(auction_date)
                    await self.upsert_live_rate(
                        db,
                        "cardamom",
                        avg_price,
                        max_price_per_kg=max_price,
                        auction_date=auction_date,
                    )
                    result["commodities_found"].append("cardamom")
                    result["scrape_status"] = "success"
                    result["auction_date"] = auction_date
                    logger.info(
                        f"Small Cardamom: avg=Rs.{avg_price}/kg, max=Rs.{max_price}/kg "
                        f"(auction date {auction_date})"
                    )
                else:
                    result["scrape_status"] = "partial"
                    logger.warning("No Small Cardamom prices parsed")

                # Also try Large Cardamom (separate call)
                try:
                    async with httpx.AsyncClient(
                        timeout=15.0, follow_redirects=True
                    ) as client:
                        resp2 = await client.get(
                            LARGE_CARDAMOM_URL,
                            headers={"User-Agent": USER_AGENT},
                        )
                        resp2.raise_for_status()

                    soup2 = BeautifulSoup(resp2.text, "lxml")
                    tables2 = soup2.find_all("table")
                    if len(tables2) >= 2:
                        lt = tables2[1]
                        lrows = lt.find_all("tr")[1:]
                        prices = []
                        for row in lrows:
                            cols = row.find_all("td")
                            if len(cols) >= 5:
                                price_text = (
                                    cols[4].get_text(strip=True).replace(",", "")
                                )
                                try:
                                    prices.append(float(price_text))
                                except (ValueError, TypeError):
                                    pass
                        # Large cardamom prices are for "large_cardamom" - we don't track this
                        # but we could if needed
                        logger.info(
                            f"Large Cardamom: {len(prices)} prices found (not stored)"
                        )
                except Exception as e:  # noqa: BLE001 — external large-cardamom scrape;
                    # failure is non-critical (not stored), any failure mode logged.
                    logger.warning(f"Large Cardamom scrape failed (non-critical): {e}")

                await db.commit()

            except httpx.TimeoutException as e:
                logger.error(f"Timeout scraping Spices Board: {e}")
                await self.log_error(db, "timeout", str(e))
                await self.send_alert_email("timeout", str(e))
                await self.set_last_known_indicative(db, "cardamom")
                result["scrape_status"] = "failed"

            except Exception as e:
                logger.error(f"Spices Board scrape error: {e}", exc_info=True)
                await self.log_error(db, "parse_error", str(e))
                await self.send_alert_email("parse_error", str(e))
                await self.set_last_known_indicative(db, "cardamom")
                result["scrape_status"] = "failed"

            await db.commit()

        return result


async def run_spices_board_scrape():
    scraper = SpicesBoardScraper()
    result = await scraper.run()
    logger.info(f"Spices Board scrape result: {json.dumps(result, default=str)}")
    if result["scrape_status"] == "failed":
        logger.error("Spices Board scrape failed — sending alert")
    return result


if __name__ == "__main__":
    asyncio.run(run_spices_board_scrape())
