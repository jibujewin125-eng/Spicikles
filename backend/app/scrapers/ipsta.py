import logging
import re

from httpx import AsyncClient
from bs4 import BeautifulSoup

from app.services.scraper_service import BaseScraper
from app.core.database import async_session_factory

logger = logging.getLogger("spicikles.scraper.ipsta")

CML_BLACK_PEPPER_URL = "https://www.commoditymarketlive.com/pepper-price/black-pepper"


class IpstaScraper(BaseScraper):
    source_name = "CML / Commodity Market Live"
    source_url = CML_BLACK_PEPPER_URL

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
        tables = soup.find_all("table", class_=re.compile(r"pricetable|table"))

        results = []

        for table in tables:
            rows = table.find_all("tr")
            for row in rows:
                cols = row.find_all("td")
                if len(cols) < 7:
                    continue

                cells_text = [c.get_text(strip=True) for c in cols]

                commodity_name = cells_text[0].lower()
                grade = cells_text[1].lower() if len(cells_text) > 1 else ""
                country = cells_text[2].lower() if len(cells_text) > 2 else ""
                market = cells_text[3].lower() if len(cells_text) > 3 else ""

                # We want black pepper from India markets like Cochin
                if "black pepper" not in commodity_name:
                    continue
                if "india" not in country:
                    continue

                price_text = cells_text[4].replace(",", "")
                try:
                    price = float(price_text)
                except (ValueError, TypeError):
                    continue

                # Use Cochin Garbled price as primary (highest quality benchmark)
                # Fall back to any Indian market price
                commodity = "black_pepper"

                if db is None:
                    async with async_session_factory() as session:
                        await self.upsert_live_rate(session, commodity, price, max_price_per_kg=price)
                        await session.commit()
                else:
                    await self.upsert_live_rate(db, commodity, price, max_price_per_kg=price)
                    await db.commit()

                results.append({"commodity": commodity, "price": price, "market": market, "grade": grade})
                logger.info(f"Black pepper: Rs.{price}/kg at {market} ({grade})")
                break  # Use first matching Indian price

        if not results:
            logger.warning("No black pepper prices found from CML")
            return {"commodities": [], "source": self.source_name, "scrape_status": "failed"}

        return {"commodities": results, "source": self.source_name, "scrape_status": "success"}
