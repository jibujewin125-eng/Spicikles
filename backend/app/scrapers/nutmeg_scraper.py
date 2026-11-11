import logging

from httpx import AsyncClient, TimeoutException

from app.core.database import async_session_factory
from app.scrapers import commoditymarketlive, kisandeals
from app.services.scraper_service import BaseScraper

logger = logging.getLogger("spicikles.scraper.nutmeg")

NUTMEG_URL = kisandeals.url_for("NUTMEG")


class NutmegScraper(BaseScraper):
    source_name = "KisanDeals"
    source_url = NUTMEG_URL

    async def record_failure(self, db, error_type: str, message: str) -> None:
        """Persist a scrape failure to scrape_error_logs.

        Mirrors ``upsert_live_rate``'s session handling: standalone runners
        pass ``db=None`` and get a short-lived session, while the scheduler's
        session is reused and committed here so the row survives (the caller
        never commits on the failure path).
        """
        if db is None:
            async with async_session_factory() as session:
                await self.log_error(session, error_type, message)
                await session.commit()
        else:
            await self.log_error(db, error_type, message)
            await db.commit()

    async def _fetch_cml_price(
        self, client: AsyncClient
    ) -> tuple[float | None, str | None]:
        """Fallback: commoditymarketlive.com.

        KisanDeals answers HTTP 403 from Render's datacenter addresses, so
        on the hosted deployment this scraper had no working source at all
        and nutmeg went stale. Turmeric and black pepper already survive
        that block through the same fallback; nutmeg had none, which is why
        it was the only commodity left frozen.

        Several paths are tried because the site has moved commodities
        between path families before, and a path that 403s or 404s must not
        fail the commodity.
        """
        for url in commoditymarketlive.candidate_urls("nutmeg"):
            try:
                resp = await client.get(url, headers=commoditymarketlive.HEADERS)
                resp.raise_for_status()
            except Exception as e:  # noqa: BLE001 — a path that 403s, 404s or
                # times out is skipped; another candidate may still work.
                logger.warning(f"CML nutmeg candidate failed ({url}): {e}")
                continue
            price = commoditymarketlive.extract_price(resp.text, "nutmeg")
            if price:
                return price, url
            logger.warning(f"CML nutmeg page carried no usable price ({url})")
        return None, None

    async def run(self, db=None) -> dict:
        price = None
        source_url = None

        async with AsyncClient(timeout=30, follow_redirects=True) as client:
            try:
                resp = await client.get(self.source_url, headers=kisandeals.HEADERS)
                resp.raise_for_status()
            except TimeoutException as e:
                # The run previously raised straight through, so a Render-side
                # failure (the Nov 2026 outage that left nutmeg stale) never
                # reached scrape_error_logs — only stdout. Record it the way the
                # Spices Board scraper does.
                logger.error(f"Nutmeg scrape timed out: {e}")
                await self.record_failure(db, "timeout", str(e))
            except Exception as e:  # noqa: BLE001 — heterogeneous fetch failure
                # surface (connect, DNS, SSL, HTTP status) — all mean no price.
                logger.error(f"Nutmeg scrape fetch failed: {e}")
                await self.record_failure(db, "fetch_error", str(e))
            else:
                price = kisandeals.extract_price(resp.text, "nutmeg")
                if price:
                    source_url = self.source_url
                else:
                    logger.warning("KisanDeals nutmeg page carried no usable price")

            if not price:
                price, source_url = await self._fetch_cml_price(client)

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
                        session,
                        commodity,
                        price,
                        max_price_per_kg=price,
                        source=source_url,
                    )
                    await session.commit()
            else:
                await self.upsert_live_rate(
                    db,
                    commodity,
                    price,
                    max_price_per_kg=price,
                    source=source_url,
                )
                await db.commit()

            result["commodities"].append(
                {"commodity": commodity, "price": price, "source": source_url}
            )
            logger.info(f"Nutmeg: Rs.{price}/kg (source: {source_url})")
        else:
            logger.warning("Could not find nutmeg price")
            result["scrape_status"] = "failed"

        return result
