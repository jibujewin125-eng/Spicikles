import logging

from httpx import AsyncClient
from bs4 import BeautifulSoup

from app.services.scraper_service import BaseScraper
from app.core.database import async_session_factory

logger = logging.getLogger("ispice.scraper.cardamom")


class CardamomIndiaScraper(BaseScraper):
    source_name = "cardamom_india"
    source_url = "https://www.cardamomindia.com/market-prices"

    async def run(self, db=None) -> dict:
        async with AsyncClient(timeout=30) as client:
            resp = await client.get(self.source_url)
            resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "lxml")
        price_str = soup.select_one(".price-high") or soup.select_one(".current-price")
        if not price_str:
            raise ValueError("Could not find price element on cardamomindia.com")
        price_text = price_str.get_text(strip=True).replace(",", "").replace("₹", "")
        price = float(price_text)
        if db is None:
            async with async_session_factory() as session:
                await self.upsert_live_rate(session, "cardamom", price)
                await session.commit()
        else:
            await self.upsert_live_rate(db, "cardamom", price)
            await db.commit()
        logger.info(f"CardamomIndiaScraper: cardamom = ₹{price}/kg")
        return {"commodity": "cardamom", "price": price, "source": self.source_name}
