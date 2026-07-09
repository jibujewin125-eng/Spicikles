import logging
import re

from httpx import AsyncClient
from bs4 import BeautifulSoup

from app.services.scraper_service import BaseScraper
from app.core.database import async_session_factory

logger = logging.getLogger("ispice.scraper.turmeric")

TURMERIC_URL = "https://www.commoditymarketlive.com/mandi-price/turmeric"


class TurmericScraper(BaseScraper):
    source_name = "CML / Commodity Market Live"
    source_url = TURMERIC_URL

    async def run(self, db=None) -> dict:
        async with AsyncClient(timeout=30, follow_redirects=True) as client:
            resp = await client.get(
                self.source_url,
                headers={
                    "User-Agent": (
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                        "AppleWebKit/537.36 (KHTML, like Gecko) "
                        "Chrome/120.0.0.0 Safari/537.36"
                    ),
                },
            )
            resp.raise_for_status()

        soup = BeautifulSoup(resp.text, "lxml")

        # Try to find price in structured data or text
        price = None

        # Look for "Rs. xxx" pattern
        price_match = re.search(r'Rs\.?\s*(\d+(?:\.\d+)?)', resp.text)
        if price_match:
            price = float(price_match.group(1))

        # Also try to find it in meta or specific elements
        if not price:
            for tag in soup.find_all(["div", "span", "strong", "h1", "h2", "h3", "p"]):
                text = tag.get_text(strip=True)
                m = re.search(r'(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)', text)
                if m:
                    price = float(m.group(1))
                    break

        result = {"commodities": [], "source": self.source_name}

        if price:
            commodity = "turmeric"
            if db is None:
                async with async_session_factory() as session:
                    await self.upsert_live_rate(session, commodity, price)
                    await session.commit()
            else:
                await self.upsert_live_rate(db, commodity, price)
                await db.commit()

            result["commodities"].append({"commodity": commodity, "price": price})
            logger.info(f"Turmeric: Rs.{price}/kg")
        else:
            logger.warning("Could not find turmeric price from CML")
            result["scrape_status"] = "failed"

        return result
