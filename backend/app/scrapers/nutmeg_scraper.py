import logging
from datetime import date

from httpx import AsyncClient

from app.core.database import async_session_factory
from app.scrapers import commoditymarketlive, kisandeals, spicesboard
from app.services.scraper_service import BaseScraper

logger = logging.getLogger("spicikles.scraper.nutmeg")

NUTMEG_URL = kisandeals.url_for("NUTMEG")

# Alternative spellings of the same KisanDeals page. The 403 seen from
# the hosted deployment is IP-based rather than path-based (the very same
# request succeeds from a residential connection), so each spelling is
# tried in turn and every attempt is recorded: a different host or slug
# can sit outside the rule that blocked the first one.
NUTMEG_URL_CANDIDATES = (
    NUTMEG_URL,
    "https://www.kisandeals.com/mandiprices/nutmeg/ALL/ALL",
    "https://kisandeals.com/mandiprices/NUTMEG/ALL/ALL",
)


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
    ) -> tuple[float | None, str | None, list[str]]:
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
        trail: list[str] = []
        for url in commoditymarketlive.candidate_urls("nutmeg"):
            try:
                resp = await client.get(url, headers=commoditymarketlive.HEADERS)
                trail.append(f"CML {url} -> HTTP {resp.status_code}")
                resp.raise_for_status()
            except Exception as e:  # noqa: BLE001 — a path that 403s, 404s or
                # times out is skipped; another candidate may still work.
                trail.append(f"CML {url} -> {type(e).__name__}: {e}")
                logger.warning(f"CML nutmeg candidate failed ({url}): {e}")
                continue
            price = commoditymarketlive.extract_price(resp.text, "nutmeg")
            if price:
                return price, url, trail
            trail.append(f"CML {url} -> no price in body")
            logger.warning(f"CML nutmeg page carried no usable price ({url})")
        return None, None, trail

    async def _fetch_kisandeals_price(
        self, client: AsyncClient
    ) -> tuple[float | None, str | None, list[str]]:
        """Try each KisanDeals spelling for the nutmeg page."""
        trail: list[str] = []
        for url in NUTMEG_URL_CANDIDATES:
            try:
                resp = await client.get(url, headers=kisandeals.HEADERS)
                trail.append(f"KisanDeals {url} -> HTTP {resp.status_code}")
                resp.raise_for_status()
            except Exception as e:  # noqa: BLE001 — every failure mode here
                # means "this spelling did not work"; the next one may.
                trail.append(f"KisanDeals {url} -> {type(e).__name__}: {e}")
                logger.warning(f"KisanDeals nutmeg candidate failed ({url}): {e}")
                continue
            price = kisandeals.extract_price(resp.text, "nutmeg")
            if price:
                return price, url, trail
            trail.append(f"KisanDeals {url} -> no price in body")
        return None, None, trail

    async def _fetch_spices_board_price(
        self, client: AsyncClient
    ) -> tuple[float | None, date | None, str | None, list[str]]:
        """Fallback: the Spices Board's current market price table.

        The Board publishes a per-kg market price for nutmeg at Cochin,
        Kerala — the same body that supplies the cardamom auction prices
        this platform already uses, and the same host, which answers the
        hosted deployment normally. That matters because KisanDeals, the
        other publisher of a nutmeg price, refuses every datacenter
        address, so on the hosted deployment it was the only source and
        it was unreachable.

        The table's own date is returned as the market date so the rate
        is attributed to the day the price was quoted rather than to the
        moment it was fetched.
        """
        trail: list[str] = []
        url = spicesboard.CURRENT_MARKET_PRICE_URL
        try:
            html = await spicesboard.fetch_html(client, url)
            trail.append(f"SpicesBoard {url} -> HTTP 200")
        except Exception as e:  # noqa: BLE001 — a failed fetch means no price
            # from this source; the remaining tiers still get their turn.
            trail.append(f"SpicesBoard {url} -> {type(e).__name__}: {e}")
            logger.warning(f"Spices Board nutmeg candidate failed ({url}): {e}")
            return None, None, None, trail

        price, market_date, grade = spicesboard.price_for(html, "nutmeg")
        if price:
            trail.append(f"SpicesBoard -> {price} Rs/kg ({grade}, {market_date})")
            return price, market_date, grade, trail
        trail.append(f"SpicesBoard {url} -> no nutmeg row")
        logger.warning("Spices Board market price table carried no nutmeg row")
        return None, None, None, trail

    async def run(self, db=None) -> dict:
        price = None
        source_url = None
        market_date = None
        trail: list[str] = []

        async with AsyncClient(timeout=30, follow_redirects=True) as client:
            price, source_url, trail = await self._fetch_kisandeals_price(client)

            if not price:
                (
                    price,
                    market_date,
                    grade,
                    sb_trail,
                ) = await self._fetch_spices_board_price(client)
                trail.extend(sb_trail)
                if price:
                    source_url = spicesboard.CURRENT_MARKET_PRICE_URL

            if not price:
                price, cml_url, cml_trail = await self._fetch_cml_price(client)
                trail.extend(cml_trail)
                if price:
                    source_url = cml_url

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
                        auction_date=market_date,
                    )
                    await session.commit()
            else:
                await self.upsert_live_rate(
                    db,
                    commodity,
                    price,
                    max_price_per_kg=price,
                    source=source_url,
                    auction_date=market_date,
                )
                await db.commit()

            result["commodities"].append(
                {"commodity": commodity, "price": price, "source": source_url}
            )
            logger.info(f"Nutmeg: Rs.{price}/kg (source: {source_url})")
        else:
            # Record every attempt, not just the last error. The block is
            # IP-based and the failure log is the only place the hosted
            # deployment's view of each source is visible.
            detail = " | ".join(trail) or "no source attempted"
            logger.warning(f"Could not find nutmeg price: {detail}")
            await self.record_failure(db, "fetch_error", detail)
            result["scrape_status"] = "failed"

        return result
