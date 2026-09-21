import logging
import re

from httpx import AsyncClient
from bs4 import BeautifulSoup

from app.services.scraper_service import BaseScraper
from app.core.database import async_session_factory

logger = logging.getLogger("spicikles.scraper.nutmeg")

NUTMEG_URL = "https://www.kisandeals.com/mandiprices/Nutmeg/ALL/ALL"


class NutmegScraper(BaseScraper):
    source_name = "KisanDeals"
    source_url = NUTMEG_URL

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

        # Look for price: "₹ 850.0 per Kg" patterns
        price = None
        patterns = [
            r'(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)\s*(?:/|per\s)?kg',
            r'(\d+(?:\.\d+)?)\s*(?:Rs\.?|₹)\s*(?:/|per\s)?kg',
        ]

        for pattern in patterns:
            match = re.search(pattern, resp.text, re.IGNORECASE)
            if match:
                price = float(match.group(1))
                break

        if not price:
            for tag in soup.find_all(["div", "span", "strong", "td", "h1", "h2", "h3", "h4"]):
                text = tag.get_text(strip=True)
                if "nutmeg" in text.lower() and ("rs" in text.lower() or "₹" in text):
                    m = re.search(r'(\d+(?:\.\d+)?)', text.replace(",", ""))
                    if m:
                        val = float(m.group(1))
                        if 50 < val < 5000:
                            price = val
                            break

        result = {"commodities": [], "source": self.source_name, "scrape_status": "success"}

        if price:
            commodity = "nutmeg"
            if db is None:
                async with async_session_factory() as session:
                    await self.upsert_live_rate(session, commodity, price, max_price_per_kg=price)
                    await session.commit()
            else:
                await self.upsert_live_rate(db, commodity, price, max_price_per_kg=price)
                await db.commit()

            result["commodities"].append({"commodity": commodity, "price": price})
            logger.info(f"Nutmeg: Rs.{price}/kg")
        else:
            logger.warning("Could not find nutmeg price")
            result["scrape_status"] = "failed"

        return result
