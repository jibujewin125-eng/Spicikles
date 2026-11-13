import logging
import re

from bs4 import BeautifulSoup
from httpx import AsyncClient

from app.core.database import async_session_factory
from app.scrapers import kisandeals
from app.services.scraper_service import BaseScraper, is_permanent_http_error

logger = logging.getLogger("spicikles.scraper.turmeric")

KISANDEALS_TURMERIC_SLUG = "TURMERIC"
CML_TURMERIC_URL = "https://www.commoditymarketlive.com/mandi-price/turmeric"


class TurmericScraper(BaseScraper):
    """Turmeric price per kg.

    KisanDeals is the primary source. commoditymarketlive.com is kept as a
    fallback: it answered HTTP 403 for turmeric (and black pepper), which is
    what froze both rates, but it can resume working without notice.
    """

    source_name = "KisanDeals"
    source_url = kisandeals.url_for(KISANDEALS_TURMERIC_SLUG)

    async def run(self, db=None) -> dict:
        result = {
            "commodities": [],
            "source": self.source_name,
            "scrape_status": "failed",
        }
        price = None
        source_url = None

        async with AsyncClient(timeout=30, follow_redirects=True) as client:
            try:
                resp = await client.get(self.source_url, headers=kisandeals.HEADERS)
                resp.raise_for_status()
                price = kisandeals.extract_price(resp.text, "turmeric")
                if price:
                    source_url = self.source_url
                else:
                    logger.warning("KisanDeals turmeric page carried no usable price")
            except Exception as e:  # noqa: BLE001 — KisanDeals turmeric scrape
                # failure modes (timeout, 403, HTML change, parse error) all mean no price.
                logger.warning(f"KisanDeals turmeric scrape failed: {e}")
                result["permanent"] = is_permanent_http_error(e)

            if not price:
                try:
                    resp = await client.get(
                        CML_TURMERIC_URL, headers=kisandeals.HEADERS
                    )
                    resp.raise_for_status()
                    price = self._extract_cml_price(
                        BeautifulSoup(resp.text, "lxml"), resp.text
                    )
                    if price:
                        source_url = CML_TURMERIC_URL
                    else:
                        logger.warning("Could not find turmeric price from CML")
                except Exception as e:  # noqa: BLE001 — CML turmeric fallback
                    # scrape: network/timeout/parse failures all recoverable.
                    logger.warning(f"CML turmeric fallback failed: {e}")
                    # The fallback is the LAST attempt, so its verdict is the
                    # final one: a permanent refusal here means waiting cannot
                    # help, and the retry loop can stop instead of backing off.
                    result["permanent"] = is_permanent_http_error(e)

        if price:
            commodity = "turmeric"
            if db is None:
                async with async_session_factory() as session:
                    await self.upsert_live_rate(
                        session,
                        commodity,
                        price,
                        max_price_per_kg=price,
                        source=source_url,
                    )
                    await session.commit()
            else:
                await self.upsert_live_rate(
                    db, commodity, price, max_price_per_kg=price, source=source_url
                )
                await db.commit()

            result["commodities"].append(
                {"commodity": commodity, "price": price, "source": source_url}
            )
            result["scrape_status"] = "success"
            logger.info(f"Turmeric: Rs.{price}/kg (source: {source_url})")
        else:
            logger.warning("Turmeric: no source returned a price")

        return result

    def _extract_cml_price(self, soup: BeautifulSoup, raw_text: str) -> float | None:
        """commoditymarketlive.com extraction, kept for the fallback path."""
        # Strategy 1: Price in a table row with "Turmeric" label
        table = soup.find("table", class_=re.compile(r"pricetable|table|price"))
        if table:
            for row in table.find_all("tr"):
                cols = row.find_all("td")
                if len(cols) >= 5:
                    row_text = row.get_text(strip=True).lower()
                    if "turmeric" in row_text:
                        for col in cols:
                            m = re.search(
                                r"(\d+(?:\.\d+)?)",
                                col.get_text(strip=True).replace(",", ""),
                            )
                            if m:
                                val = float(m.group(1))
                                if 20 < val < 20000:
                                    return val

        # Strategy 2: Price in structured element like <span class="price">
        price_el = soup.select_one(
            "[class*='price'], [class*='Price'], #price, .rate, .amount"
        )
        if price_el:
            text = price_el.get_text(strip=True)
            m = re.search(r"(?:Rs\.?|₹)?\s*(\d+(?:\.\d+)?)", text)
            if m:
                val = float(m.group(1))
                if 20 < val < 20000:
                    return val

        # Strategy 3: Look for "Rs. xxx" pattern near "turmeric" in raw text
        turmeric_section = re.split(r"(?:turmeric|हल्दी)", raw_text, flags=re.IGNORECASE)
        if len(turmeric_section) > 1:
            for section in turmeric_section[1:3]:
                m = re.search(r"(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)", section[:500])
                if m:
                    val = float(m.group(1))
                    if 20 < val < 20000:
                        return val

        # Strategy 4: Any "Rs. xxx" pattern in the full text (fallback)
        for match in re.finditer(r"(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)", raw_text):
            val = float(match.group(1))
            if 20 < val < 20000:
                return val

        # Strategy 5: Iterate all text elements for price + turmeric proximity
        for tag in soup.find_all(
            ["div", "span", "td", "strong", "h1", "h2", "h3", "p"]
        ):
            tag_text = tag.get_text(strip=True).lower()
            if "turmeric" in tag_text or "हल्दी" in tag_text:
                parent = tag.parent
                if parent:
                    m = re.search(r"(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)", parent.get_text())
                    if m:
                        val = float(m.group(1))
                        if 20 < val < 20000:
                            return val

        return None
