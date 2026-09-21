import asyncio
import json
import logging
from datetime import datetime, timezone

import httpx
from bs4 import BeautifulSoup

from app.core.database import async_session_factory
from app.services.scraper_service import BaseScraper

logger = logging.getLogger("spicikles.scraper.spices_board")

SMALL_CARDAMOM_URL = "https://www.indianspices.com/marketing/price/domestic/daily-price-small.html"
LARGE_CARDAMOM_URL = "https://www.indianspices.com/marketing/price/domestic/daily-price-large.html"


class SpicesBoardScraper(BaseScraper):
    source_name = "Spices Board India"
    source_url = SMALL_CARDAMOM_URL

    async def run(self) -> dict:
        result = {
            "source_url": self.source_url,
            "scrape_status": "failed",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "commodities_found": [],
        }

        async with async_session_factory() as db:
            try:
                async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
                    response = await client.get(
                        SMALL_CARDAMOM_URL,
                        headers={
                            "User-Agent": (
                                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                                "AppleWebKit/537.36 (KHTML, like Gecko) "
                                "Chrome/120.0.0.0 Safari/537.36"
                            ),
                        },
                    )
                    response.raise_for_status()

                soup = BeautifulSoup(response.text, "lxml")
                tables = soup.find_all("table")

                if len(tables) < 2:
                    raise ValueError("Could not find Small Cardamom auction table")

                price_table = tables[1]
                rows = price_table.find_all("tr")[1:]

                # Calculate average price and max price across all auctioneers for Small Cardamom
                total_avg = 0.0
                total_max = 0.0
                count = 0

                for row in rows:
                    cols = row.find_all("td")
                    if len(cols) >= 8:
                        avg_text = cols[7].get_text(strip=True).replace(",", "")
                        max_text = cols[6].get_text(strip=True).replace(",", "")
                        try:
                            avg_price = float(avg_text)
                            max_price = float(max_text)
                            total_avg += avg_price
                            total_max += max_price
                            count += 1
                        except (ValueError, TypeError):
                            pass

                if count > 0:
                    avg_price = round(total_avg / count, 2)
                    max_price = round(total_max / count, 2)
                    await self.upsert_live_rate(db, "cardamom", avg_price, max_price_per_kg=max_price)
                    result["commodities_found"].append("cardamom")
                    result["scrape_status"] = "success"
                    logger.info(f"Small Cardamom: avg=Rs.{avg_price}/kg, max=Rs.{max_price}/kg (from {count} auctioneers)")
                else:
                    result["scrape_status"] = "partial"
                    logger.warning("No Small Cardamom prices parsed")

                # Also try Large Cardamom (separate call)
                try:
                    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
                        resp2 = await client.get(
                            LARGE_CARDAMOM_URL,
                            headers={
                                "User-Agent": (
                                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                                    "Chrome/120.0.0.0 Safari/537.36"
                                ),
                            },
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
                                price_text = cols[4].get_text(strip=True).replace(",", "")
                                try:
                                    prices.append(float(price_text))
                                except (ValueError, TypeError):
                                    pass
                        # Large cardamom prices are for "large_cardamom" - we don't track this
                        # but we could if needed
                        logger.info(f"Large Cardamom: {len(prices)} prices found (not stored)")
                except Exception as e:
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
