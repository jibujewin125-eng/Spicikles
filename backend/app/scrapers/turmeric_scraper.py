import logging
import re

from httpx import AsyncClient
from bs4 import BeautifulSoup

from app.services.scraper_service import BaseScraper
from app.core.database import async_session_factory

logger = logging.getLogger("spicikles.scraper.turmeric")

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
        price = self._extract_price(soup, resp.text)

        result = {"commodities": [], "source": self.source_name, "scrape_status": "success"}

        if price:
            commodity = "turmeric"
            if db is None:
                async with async_session_factory() as session:
                    await self.upsert_live_rate(session, commodity, price, max_price_per_kg=price)
                    await session.commit()
            else:
                await self.upsert_live_rate(db, commodity, price, max_price_per_kg=price)
                await db.commit()

            result["commodities"].append({"commodity": commodity, "price": price})
            logger.info(f"Turmeric: Rs.{price}/kg")
        else:
            logger.warning("Could not find turmeric price from CML")
            result["scrape_status"] = "failed"

        return result

    def _extract_price(self, soup: BeautifulSoup, raw_text: str) -> float | None:
        # Strategy 1: Price in a table row with "Turmeric" label
        table = soup.find("table", class_=re.compile(r"pricetable|table|price"))
        if table:
            for row in table.find_all("tr"):
                cols = row.find_all("td")
                if len(cols) >= 5:
                    row_text = row.get_text(strip=True).lower()
                    if "turmeric" in row_text:
                        for col in cols:
                            m = re.search(r'(\d+(?:\.\d+)?)', col.get_text(strip=True).replace(",", ""))
                            if m:
                                val = float(m.group(1))
                                if 20 < val < 20000:
                                    return val

        # Strategy 2: Price in structured element like <span class="price">
        price_el = soup.select_one("[class*='price'], [class*='Price'], #price, .rate, .amount")
        if price_el:
            text = price_el.get_text(strip=True)
            m = re.search(r'(?:Rs\.?|₹)?\s*(\d+(?:\.\d+)?)', text)
            if m:
                val = float(m.group(1))
                if 20 < val < 20000:
                    return val

        # Strategy 3: Look for "Rs. xxx" pattern near "turmeric" in raw text
        turmeric_section = re.split(r'(?:turmeric|हल्दी)', raw_text, flags=re.IGNORECASE)
        if len(turmeric_section) > 1:
            for section in turmeric_section[1:3]:
                m = re.search(r'(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)', section[:500])
                if m:
                    val = float(m.group(1))
                    if 20 < val < 20000:
                        return val

        # Strategy 4: Any "Rs. xxx" pattern in the full text (fallback)
        for match in re.finditer(r'(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)', raw_text):
            val = float(match.group(1))
            if 20 < val < 20000:
                return val

        # Strategy 5: Iterate all text elements for price + turmeric proximity
        for tag in soup.find_all(["div", "span", "td", "strong", "h1", "h2", "h3", "p"]):
            tag_text = tag.get_text(strip=True).lower()
            if "turmeric" in tag_text or "हल्दी" in tag_text:
                parent = tag.parent
                if parent:
                    m = re.search(r'(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)', parent.get_text())
                    if m:
                        val = float(m.group(1))
                        if 20 < val < 20000:
                            return val

        return None
