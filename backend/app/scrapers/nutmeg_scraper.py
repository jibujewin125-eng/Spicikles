"""Nutmeg market rate.

Where the price comes from
--------------------------
The Spices Board's "current market price" table is the authority for
nutmeg: it publishes a per-kg price for Cochin, Kerala, and it answers
Render normally.

The table is published per spice, and the page's UNFILTERED view renders
only the rows for the LATEST published date. So on any day the Board
published pepper but not nutmeg, the unfiltered page carried no nutmeg
row at all - and a scraper that fetched that page and looked for nutmeg
in it read "the Board has no nutmeg price" where the truth was "the
Board has no nutmeg row for today". That is what made nutmeg fail at
random: it failed whenever another spice happened to be fresher.

The Board's own filter (`?filterSpice=Nutmeg`) returns the spice's whole
published series, so the newest row in the response is always the newest
price the Board actually published. This scraper asks for that, and
treats an empty series as "no new data published", which is what it is.

The other publishers
--------------------
KisanDeals is the second source. It refuses every datacenter address -
Render's included - with HTTP 403, so from the hosted deployment it never
answers, though it answers perfectly from a residential connection. It is
kept as a fallback because its price is a genuine market quote; the 403
is recognised as permanent so it is not retried.

commoditymarketlive.com is no longer used for nutmeg: its
`/mandi-price/nutmeg` path answers HTTP 500 from every network, and the
site's own commodity index has no nutmeg entry at all, so there is
nothing there to fetch.
"""

import logging
from dataclasses import dataclass, field
from datetime import date

from httpx import AsyncClient
from sqlalchemy import delete

from app.core.database import async_session_factory
from app.models import HistoricalRate
from app.scrapers import kisandeals, spicesboard
from app.services.scraper_service import BaseScraper, is_permanent_http_error

logger = logging.getLogger("spicikles.scraper.nutmeg")

# How far back to ask the Board for. The filtered page returns a whole
# series, so the window is what bounds the response; 30 days is ample
# for a spice the Board publishes most days.
LOOKBACK_DAYS = 30

# How much further to look when the short window comes back empty. The
# Board has published nutmeg on most days since April 2025, so a window
# this wide coming back empty means the filter is not working - not that
# the Board has gone quiet for six months.
WIDE_LOOKBACK_DAYS = 180

# How many published days a window has to carry before the price history
# is rewritten from it. Below this the response is too thin to be the
# Board's real output, and rewriting good history from it would be worse
# than leaving the history alone.
MIN_SERIES_ROWS = 5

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


@dataclass
class SourceAttempt:
    """What one source answered.

    ``answered`` means the source responded - a 200 that carried no row
    is still an answer, and it means something quite different from a
    refused request. ``broken`` means the response cannot be believed: the
    page no longer carries the table we know how to read, or the filter
    appears not to have been applied. A broken response says nothing
    about whether the publisher has published anything, so it must never
    be read as "no new data". ``transient`` means the failure was the
    kind that asking again might fix.
    """

    price: float | None = None
    market_date: date | None = None
    grade: str | None = None
    url: str | None = None
    answered: bool = False
    broken: bool = False
    transient: bool = False
    trail: list[str] = field(default_factory=list)
    # Every price the publisher published in the window, oldest first.
    series: list[tuple[date, float]] = field(default_factory=list)
    # The window the series covers.
    window: tuple[date, date] | None = None


class NutmegScraper(BaseScraper):
    source_name = "Spices Board India"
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

    async def _fetch_spices_board_price(self, client: AsyncClient) -> SourceAttempt:
        """The Board's filtered market-price table - the primary source.

        The filter matters: the unfiltered table shows only the rows for
        the latest published date, so a spice that was published on
        another day is invisible on it. Asking for one spice returns that
        spice's whole series and the newest row in it is the newest price
        the Board published.
        """
        attempt = SourceAttempt()
        date_from, date_to = spicesboard.lookback_window(LOOKBACK_DAYS)
        url = spicesboard.current_market_price_url("Nutmeg", date_from, date_to)
        attempt.url = url

        try:
            html = await spicesboard.fetch_html(client, url)
        except Exception as e:  # noqa: BLE001 — a failed fetch means this
            # source is out; the remaining tiers still get their turn.
            attempt.trail.append(f"SpicesBoard {url} -> {type(e).__name__}: {e}")
            attempt.transient = not is_permanent_http_error(e)
            logger.warning(f"Spices Board nutmeg candidate failed ({url}): {e}")
            return attempt

        attempt.answered = True
        attempt.trail.append(f"SpicesBoard {url} -> HTTP 200")

        if not spicesboard.market_price_table_present(html):
            # The page answered, but it no longer carries the table we know
            # how to read. That is a broken scraper, not a quiet publisher,
            # and it must not be mistaken for one.
            attempt.trail.append(
                f"SpicesBoard {url} -> the market-price table is not on the page"
            )
            attempt.broken = True
            attempt.transient = True
            logger.warning("Spices Board page no longer carries the market-price table")
            return attempt

        price, market_date, grade = spicesboard.latest_price_for(html, "nutmeg")
        if price:
            attempt.price = price
            attempt.market_date = market_date
            attempt.grade = grade
            attempt.series = spicesboard.price_series_for(html, "nutmeg")
            attempt.window = (date_from, date_to)
            attempt.trail.append(
                f"SpicesBoard -> {price} Rs/kg ({grade}, {market_date})"
            )
            return attempt

        # Nothing in the short window. Look further back before concluding
        # that the Board has simply not published: if the filter were
        # broken, the short window would be empty too.
        wide_from, wide_to = spicesboard.lookback_window(WIDE_LOOKBACK_DAYS)
        wide_url = spicesboard.current_market_price_url("Nutmeg", wide_from, wide_to)
        try:
            wide_html = await spicesboard.fetch_html(client, wide_url)
        except Exception as e:  # noqa: BLE001 — the wide lookup is a second
            # opinion, not a requirement; its failure only means we cannot
            # rule out a broken filter.
            attempt.trail.append(f"SpicesBoard {wide_url} -> {type(e).__name__}: {e}")
        else:
            wide_price, wide_date, _ = spicesboard.latest_price_for(wide_html, "nutmeg")
            if wide_price:
                attempt.trail.append(
                    f"SpicesBoard {wide_url} -> last published {wide_date} "
                    f"({wide_price} Rs/kg); nothing in the last {LOOKBACK_DAYS} days"
                )
                logger.info(
                    f"Spices Board published no nutmeg in the last {LOOKBACK_DAYS} days; "
                    f"the last published price is from {wide_date}"
                )
                return attempt
            attempt.trail.append(
                f"SpicesBoard {wide_url} -> no nutmeg row in {WIDE_LOOKBACK_DAYS} days either"
            )
            attempt.broken = True
            attempt.transient = True
            logger.warning(
                f"Spices Board published no nutmeg in {WIDE_LOOKBACK_DAYS} days - "
                f"the filter is more likely broken than the publisher silent"
            )
            return attempt

        attempt.trail.append(
            f"SpicesBoard {url} -> no nutmeg row in the last {LOOKBACK_DAYS} days"
        )
        logger.warning("Spices Board market price table carried no nutmeg row")
        return attempt

    async def _fetch_kisandeals_price(self, client: AsyncClient) -> SourceAttempt:
        """Try each KisanDeals spelling for the nutmeg page."""
        attempt = SourceAttempt()
        for url in NUTMEG_URL_CANDIDATES:
            try:
                resp = await client.get(url, headers=kisandeals.HEADERS)
                attempt.trail.append(f"KisanDeals {url} -> HTTP {resp.status_code}")
                resp.raise_for_status()
            except Exception as e:  # noqa: BLE001 — every failure mode here
                # means "this spelling did not work"; the next one may.
                attempt.trail.append(f"KisanDeals {url} -> {type(e).__name__}: {e}")
                if not is_permanent_http_error(e):
                    attempt.transient = True
                logger.warning(f"KisanDeals nutmeg candidate failed ({url}): {e}")
                continue

            attempt.answered = True
            price = kisandeals.extract_price(resp.text, "nutmeg")
            if price:
                attempt.price = price
                attempt.url = url
                history = kisandeals.extract_history(resp.text)
                if history:
                    attempt.market_date = history[-1][0]
                attempt.trail.append(
                    f"KisanDeals -> {price} Rs/kg (market date {attempt.market_date})"
                )
                return attempt
            attempt.trail.append(f"KisanDeals {url} -> no price in body")
        return attempt

    async def _publish(
        self,
        db,
        price: float,
        market_date: date | None,
        source_url: str,
        series: list[tuple[date, float]] | None = None,
        window: tuple[date, date] | None = None,
    ) -> None:
        """Store the rate with the market date the publisher gave it.

        The Board publishes a commodity on the days it chooses, so the
        market date of the price it published can be older than today -
        nutmeg was last published on 09-Nov when this was written, five
        days earlier. That is not a stale source: the source answered,
        and this is the newest price it has. So the rate is published as
        live, and the market date travels with it so the interface can
        say which day the price is from.

        ``is_indicative`` keeps the meaning the rest of the platform
        gives it - "we are not in sync with the source" - which is what
        the freshness check sets when a rate has not been refreshed for
        24 hours. Marking a rate indicative because its publisher is
        quiet would tell a trader that the source was failing when it
        was not.
        """
        if db is None:
            async with async_session_factory() as session:
                await self._store(
                    session, price, market_date, source_url, series, window
                )
                await session.commit()
        else:
            await self._store(db, price, market_date, source_url, series, window)
            await db.commit()

    async def _store(
        self,
        db,
        price: float,
        market_date: date | None,
        source_url: str,
        series: list[tuple[date, float]] | None,
        window: tuple[date, date] | None,
    ) -> None:
        await self.upsert_live_rate(
            db,
            "nutmeg",
            price,
            max_price_per_kg=price,
            source=source_url,
            is_indicative=False,
            auction_date=market_date,
        )
        if series and window:
            await self._publish_series(db, series, window[0], window[1])

    async def _publish_series(
        self,
        db,
        series: list[tuple[date, float]],
        window_start: date,
        window_end: date,
    ) -> None:
        """Replace this window's history with the Board's published series.

        The history used to be written from KisanDeals, whose page this
        deployment cannot reach (it answers 403 to every datacenter
        address) and whose prices have been frozen at one value since
        October. The Board is the authority for nutmeg now, so the window
        it covers is written from the Board: every day it published -
        overwriting what the old source wrote for the same day - and the
        days it did not publish are removed rather than left standing at
        a price from a source we no longer price from.

        Without this the application contradicted itself: the live rate
        would be the Board's Rs.615 while the chart beside it showed a
        flat Rs.647 line that had not moved since October.
        """
        if len(series) < MIN_SERIES_ROWS:
            # Too thin to be the Board's real output. Writing it would
            # replace good history with a near-empty one.
            logger.warning(
                f"Nutmeg: the Board returned only {len(series)} prices in the window - "
                f"leaving the price history alone"
            )
            return

        await db.execute(
            delete(HistoricalRate).where(
                HistoricalRate.commodity == "nutmeg",
                HistoricalRate.date >= window_start,
                HistoricalRate.date <= window_end,
            )
        )
        for day, series_price in series:
            db.add(
                HistoricalRate(
                    commodity="nutmeg",
                    price_per_kg=series_price,
                    date=day,
                )
            )
        logger.info(
            f"Nutmeg: wrote {len(series)} published prices "
            f"({series[0][0]} .. {series[-1][0]}) into the price history"
        )

    async def _keep_last_known(self, db) -> bool:
        """Keep the stored rate when the publisher simply had nothing new.

        Returns True when a stored rate was found and kept, False when
        there is nothing to keep - which is a real problem, because it
        means the commodity has never had a price.
        """
        if db is None:
            async with async_session_factory() as session:
                return await self.refresh_last_known(session, "nutmeg")
        return await self.refresh_last_known(db, "nutmeg")

    async def run(self, db=None) -> dict:
        result = {
            "commodities": [],
            "source": self.source_name,
            "scrape_status": "failed",
        }

        async with AsyncClient(timeout=30, follow_redirects=True) as client:
            board = await self._fetch_spices_board_price(client)
            kisandeals_attempt = None
            if board.price is None:
                kisandeals_attempt = await self._fetch_kisandeals_price(client)

        trail = list(board.trail)
        transient = board.transient
        if kisandeals_attempt is not None:
            trail.extend(kisandeals_attempt.trail)
            transient = transient or kisandeals_attempt.transient

        chosen = board if board.price is not None else kisandeals_attempt
        if chosen is not None and chosen.price is not None:
            await self._publish(
                db,
                chosen.price,
                chosen.market_date,
                chosen.url or self.source_url,
                series=chosen.series,
                window=chosen.window,
            )
            result["scrape_status"] = "success"
            result["commodities"].append(
                {
                    "commodity": "nutmeg",
                    "price": chosen.price,
                    "source": chosen.url,
                }
            )
            logger.info(
                f"Nutmeg: Rs.{chosen.price}/kg "
                f"(source: {chosen.url}, market date: {chosen.market_date})"
            )
            return result

        # --- no price ---------------------------------------------------
        # The Board answered, its table is intact, and it has simply
        # published nothing new. That is not a scrape failure: the source
        # is reachable, the commodity is simply quoted on some days and not
        # others. The last known rate stays in force, no failure is
        # recorded and nothing is retried.
        if board.answered and not board.broken and await self._keep_last_known(db):
            result["scrape_status"] = "no_new_data"
            logger.info(
                "Nutmeg: the Board published no new price - keeping the last known rate"
            )
            return result

        # Every source refused, timed out or was unreachable. Record every
        # attempt, not just the last error, and say whether asking again
        # could change the answer.
        detail = "nutmeg: " + (" | ".join(trail) or "no source attempted")
        logger.warning(f"Could not find nutmeg price: {detail}")
        await self.record_failure(db, "fetch_error", detail)
        result["scrape_status"] = "failed"
        result["permanent"] = not transient
        return result
