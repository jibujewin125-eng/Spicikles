import logging

from httpx import AsyncClient

from app.core.database import async_session_factory
from app.scrapers import kisandeals
from app.services.scraper_service import BaseScraper

logger = logging.getLogger("spicikles.scraper.nutmeg")

NUTMEG_URL = kisandeals.url_for("NUTMEG")


class NutmegScraper(BaseScraper):
    source_name = "KisanDeals"
    source_url = NUTMEG_URL

    async def run(self, db=None) -> dict:
        async with AsyncClient(timeout=30, follow_redirects=True) as client:
            resp = await client.get(self.source_url, headers=kisandeals.HEADERS)
            resp.raise_for_status()

        price = kisandeals.extract_price(resp.text, "nutmeg")

        result = {
            "commodities": [],
            "source": self.source_name,
            "scrape_status": "success",
        }

        if price:
            commodity = "nutmeg"
            if db is None:
                async with async_session_factory() as session:
                    await self.upsert_live_rate(
                        session, commodity, price, max_price_per_kg=price
                    )
                    await session.commit()
            else:
                await self.upsert_live_rate(
                    db, commodity, price, max_price_per_kg=price
                )
                await db.commit()

            result["commodities"].append({"commodity": commodity, "price": price})
            logger.info(f"Nutmeg: Rs.{price}/kg")
        else:
            logger.warning("Could not find nutmeg price")
            result["scrape_status"] = "failed"

        return result
