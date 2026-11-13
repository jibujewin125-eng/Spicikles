import asyncio
import json
import logging
import re
from datetime import UTC, date, datetime

import httpx
from bs4 import BeautifulSoup

from app.core.database import async_session_factory
from app.scrapers import commoditymarketlive, spicesboard
from app.services.scraper_service import BaseScraper, is_permanent_http_error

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

# The Spices Board archive page embeds the full auction history, so it is a
# ~1.5 MB document. Measured from a datacenter link the download takes
# ~20 s and roughly half of the attempts fail outright (connect reset or
# connect timeout), which is what the 15 s timeout was racing: every run
# died with an empty TimeoutException before a single byte was parsed.
# The budget below covers a slow-but-successful download; the scheduler's
# retry loop (3 attempts with backoff) covers the ones that do not.
SCRAPE_TIMEOUT_SECONDS = 60.0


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

    async def _apply_cml_fallback(self, db, result: dict) -> None:
        """Publish a cardamom price from commoditymarketlive.com instead.

        The Spices Board archive page is the auction authority, but it is a
        ~1.5 MB document on a link that is slow and intermittently
        unreachable, so it can be gone for a whole day. commoditymarketlive.com
        is the same fallback that keeps turmeric and black pepper alive when
        KisanDeals blocks the hosting IP, so cardamom now has one too
        instead of being the only commodity with no second source.
        """
        for url in commoditymarketlive.candidate_urls("cardamom"):
            try:
                async with httpx.AsyncClient(
                    timeout=SCRAPE_TIMEOUT_SECONDS, follow_redirects=True
                ) as client:
                    resp = await client.get(url, headers=commoditymarketlive.HEADERS)
                    resp.raise_for_status()
            except Exception as e:  # noqa: BLE001 — a candidate path that
                # 403s, 404s or times out is skipped; the next may work.
                logger.warning(f"CML cardamom candidate failed ({url}): {e}")
                # The LAST candidate's verdict is the final one, so the retry
                # loop can tell a permanent refusal from a transient failure.
                result["permanent"] = is_permanent_http_error(e)
                continue

            price = commoditymarketlive.extract_price(resp.text, "cardamom")
            if not price:
                logger.warning(f"CML cardamom page carried no usable price ({url})")
                continue

            await self.upsert_live_rate(
                db,
                "cardamom",
                price,
                max_price_per_kg=price,
                source=url,
            )
            await db.commit()
            result["scrape_status"] = "success"
            result["commodities_found"].append("cardamom")
            result["source_url"] = url
            logger.info(f"Cardamom fallback: Rs.{price}/kg (source: {url})")
            return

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
                    timeout=SCRAPE_TIMEOUT_SECONDS, follow_redirects=True
                ) as client:
                    response_text = await spicesboard.fetch_html(
                        client, SMALL_CARDAMOM_URL
                    )

                soup = BeautifulSoup(response_text, "lxml")

                # Prefer the archive: the latest auction day, not a blend.
                day_prices = latest_auction_day_prices(
                    extract_archive_records(response_text)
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
                    # The archive JSON and the table fallback both came up
                    # empty — try the second source before giving up.
                    await self._apply_cml_fallback(db, result)

                # Also try Large Cardamom (separate call)
                try:
                    async with httpx.AsyncClient(
                        timeout=SCRAPE_TIMEOUT_SECONDS, follow_redirects=True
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
                # httpx's TimeoutException has an empty str(), which is why
                # every cardamom timeout landed in scrape_error_logs with a
                # blank message and no way to tell it from a parse failure.
                # Name the URL and the budget that was exceeded.
                detail = (
                    f"Timed out after {SCRAPE_TIMEOUT_SECONDS:.0f}s fetching "
                    f"{SMALL_CARDAMOM_URL}: {type(e).__name__}"
                )
                logger.error(f"Timeout scraping Spices Board: {detail}")
                await self.log_error(db, "timeout", detail)
                await self.send_alert_email("timeout", detail)
                await self.set_last_known_indicative(db, "cardamom")
                result["scrape_status"] = "failed"
                await self._apply_cml_fallback(db, result)

            except Exception as e:
                detail = f"{type(e).__name__}: {e}"
                logger.error(f"Spices Board scrape error: {detail}", exc_info=True)
                await self.log_error(db, "parse_error", detail)
                await self.send_alert_email("parse_error", detail)
                await self.set_last_known_indicative(db, "cardamom")
                result["scrape_status"] = "failed"
                # A permanent refusal (a 4xx other than 408/429) cannot be
                # fixed by waiting; the retry loop uses this to stop instead
                # of backing off three times for the same answer.
                result["permanent"] = is_permanent_http_error(e)
                await self._apply_cml_fallback(db, result)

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
