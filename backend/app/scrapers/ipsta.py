import logging
import re

from bs4 import BeautifulSoup
from httpx import AsyncClient

from app.core.database import async_session_factory
from app.scrapers import kisandeals
from app.services.scraper_service import BaseScraper, is_permanent_http_error

logger = logging.getLogger("spicikles.scraper.ipsta")

KISANDEALS_BLACK_PEPPER_SLUG = "BLACK-PEPPER"
CML_BLACK_PEPPER_URL = "https://www.commoditymarketlive.com/pepper-price/black-pepper"


class IpstaScraper(BaseScraper):
    """Black pepper price per kg.

    KisanDeals is the primary source. commoditymarketlive.com is kept as a
    fallback: it answered HTTP 403 for black pepper (and turmeric), which is
    what froze both rates, but it can resume working without notice.
    """

    source_name = "KisanDeals"
    source_url = kisandeals.url_for(KISANDEALS_BLACK_PEPPER_SLUG)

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
                price = kisandeals.extract_price(resp.text, "black pepper")
                if price:
                    source_url = self.source_url
                else:
                    logger.warning(
                        "KisanDeals black pepper page carried no usable price"
                    )
            except Exception as e:  # noqa: BLE001 — external site scrape:
                # heterogeneous failure modes (timeout, markup change, rate-limit,
                # SSL, parse error) all mean the same thing — no price today.
                logger.warning(f"KisanDeals black pepper scrape failed: {e}")
                result["permanent"] = is_permanent_http_error(e)

            if not price:
                try:
                    resp = await client.get(
                        CML_BLACK_PEPPER_URL, headers=kisandeals.HEADERS
                    )
                    resp.raise_for_status()
                    price = self._extract_cml_price(BeautifulSoup(resp.text, "lxml"))
                    if price:
                        source_url = CML_BLACK_PEPPER_URL
                    else:
                        logger.warning("No black pepper prices found from CML")
                except Exception as e:  # noqa: BLE001 — external CML fallback
                    # scrape: same heterogeneous-failure surface as primary.
                    logger.warning(f"CML black pepper fallback failed: {e}")
                    # The fallback is the LAST attempt, so its verdict is the
                    # final one: a permanent refusal here means waiting cannot
                    # help, and the retry loop can stop instead of backing off.
                    result["permanent"] = is_permanent_http_error(e)

        if not price:
            logger.warning("Black pepper: no source returned a price")
            return result

        commodity = "black_pepper"
        if db is None:
            async with async_session_factory() as session:
                await self.upsert_live_rate(
                    session, commodity, price, max_price_per_kg=price, source=source_url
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
        logger.info(f"Black pepper: Rs.{price}/kg (source: {source_url})")
        return result

    def _extract_cml_price(self, soup: BeautifulSoup) -> float | None:
        """commoditymarketlive.com extraction, kept for the fallback path."""
        tables = soup.find_all("table", class_=re.compile(r"pricetable|table"))

        for table in tables:
            rows = table.find_all("tr")
            for row in rows:
                cols = row.find_all("td")
                if len(cols) < 7:
                    continue

                cells_text = [c.get_text(strip=True) for c in cols]

                commodity_name = cells_text[0].lower()
                country = cells_text[2].lower() if len(cells_text) > 2 else ""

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

                return price

        return None
