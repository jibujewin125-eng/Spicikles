"""Spices Board "current market price" table.

The Spices Board (indianspices.com) publishes a market-price table at
``/marketing/price/domestic/current-market-price.html``: date, spice,
market centre, state, grade and a per-kg price for the commodities it
tracks outside the auction system.

This is the source that rescued nutmeg. Its only other publisher,
KisanDeals, answers HTTP 403 to every datacenter address — Render's
included, and the jina reader's as well — so the hosted deployment had
no way to reach it. The Spices Board answers Render normally (the
cardamom auction scrape has always come from here), and this table
carries nutmeg.

The table is static HTML — no JavaScript — so it parses with the same
BeautifulSoup approach used for the auction pages.
"""

import asyncio
import logging
import re
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlencode

from bs4 import BeautifulSoup

from app.services.scraper_service import is_permanent_http_error

logger = logging.getLogger("spicikles.scraper.spicesboard")

CURRENT_MARKET_PRICE_URL = (
    "https://www.indianspices.com/marketing/price/domestic/current-market-price.html"
)


def current_market_price_url(
    spice: str,
    date_from: date | None = None,
    date_to: date | None = None,
) -> str:
    """The current-market-price table, filtered to one spice.

    The UNFILTERED table renders only the rows for the latest published
    date. A spice the Board did not publish that day is therefore simply
    absent from the page - which is not the same thing as "the Board has
    no price for this spice". Nutmeg was published almost every day from
    September to November, yet an unfiltered fetch returned no nutmeg row
    whenever pepper happened to be the fresher spice, and the scraper read
    that absence as a broken source.

    The page's own filter is a GET form (``filterSpice``, ``filterState``,
    ``dateFrom``, ``dateTo``). Asking it for one spice returns that
    spice's whole published series, so the newest row in the response is
    always the newest price the Board actually published - which is the
    difference between "no new data today" and "this commodity has no
    source".
    """
    params: dict[str, str] = {"filterSpice": spice}
    if date_from is not None:
        params["dateFrom"] = date_from.isoformat()
    if date_to is not None:
        params["dateTo"] = date_to.isoformat()
    return f"{CURRENT_MARKET_PRICE_URL}?{urlencode(params)}"


def market_price_table_present(html: str) -> bool:
    """Whether the page still carries the Board's market-price table.

    The table is there even when the filter matched nothing - the Board
    renders its header row and an empty body - so this tells "the
    publisher has not published anything" apart from "the page no longer
    looks like the page we know how to read". The second is a broken
    scraper, and it must never be mistaken for a quiet day.
    """
    soup = BeautifulSoup(html, "lxml")
    for table in soup.find_all("table"):
        for tr in table.find_all("tr"):
            cells = [
                c.get_text(" ", strip=True).lower() for c in tr.find_all(["td", "th"])
            ]
            if "spice" in cells and "market centre" in cells:
                return True
    return False


def lookback_window(days: int = 30, today: date | None = None) -> tuple[date, date]:
    """The date range to ask the Board for: the last ``days``, up to today."""
    end = today or datetime.now(UTC).date()
    return end - timedelta(days=days), end


USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)

HEADERS = {"User-Agent": USER_AGENT}

MARKET_DATE_FORMAT = "%d-%b-%Y"

# Which grade to publish when a spice is listed more than once.
#
# Nutmeg is listed "With Shell" (the dried shell, a lower-value
# byproduct) and "Without Shell" (the kernel — the seed that is actually
# traded as nutmeg, and the grade the market rate has always used).
# Pepper is listed garbled and ungarbled, and ungarbled is the tradable
# whole black pepper. The first preference is used when present; any
# other row for the spice is used when it is not.
GRADE_PREFERENCE: dict[str, tuple[str, ...]] = {
    "nutmeg": ("without shell",),
    "pepper": ("ungarbled",),
}


def _to_float(text: str) -> float | None:
    """Parse a table cell into a float, or None for the page's "-" cells."""
    cleaned = re.sub(r"[^\d.]", "", (text or "").replace(",", ""))
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def parse_market_prices(html: str) -> list[dict]:
    """Every priced row of the current-market-price table.

    Each row is a dict with ``date``, ``spice``, ``market``, ``state``,
    ``grade``, ``source`` and the ``min``/``max``/``avg`` per-kg prices.
    """
    soup = BeautifulSoup(html, "lxml")
    rows: list[dict] = []

    for table in soup.find_all("table"):
        for tr in table.find_all("tr"):
            cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
            # Date | Spice | Market Centre | State | Grade | Source |
            # Min | Max | Avg
            if len(cells) < 9:
                continue
            try:
                # DTZ007: the cell is a pure date string (DD-Mon-YYYY) with
                # no timezone information; converting to date (not datetime)
                # keeps it timezone-independent.
                market_date = datetime.strptime(cells[0], MARKET_DATE_FORMAT).date()  # noqa: DTZ007
            except ValueError:
                continue
            spice = cells[1].strip()
            if not spice:
                continue
            rows.append(
                {
                    "date": market_date,
                    "spice": spice,
                    "market": cells[2].strip(),
                    "state": cells[3].strip(),
                    "grade": cells[4].strip(),
                    "source": cells[5].strip(),
                    "min": _to_float(cells[6]),
                    "max": _to_float(cells[7]),
                    "avg": _to_float(cells[8]),
                }
            )

    return rows


def price_for(
    html: str, spice: str, grade_preference: tuple[str, ...] = ()
) -> tuple[float | None, date | None, str | None]:
    """Per-kg price for a spice from the current-market-price table.

    Returns ``(price, market_date, grade)``. The price is the row's
    average, falling back to the maximum when only that is published.
    """
    rows = [
        row
        for row in parse_market_prices(html)
        if row["spice"].lower() == spice.lower()
    ]
    if not rows:
        return None, None, None

    preferred = grade_preference or GRADE_PREFERENCE.get(spice.lower(), ())
    chosen = None
    for want in preferred:
        for row in rows:
            if want in row["grade"].lower():
                chosen = row
                break
        if chosen:
            break
    if chosen is None:
        chosen = rows[0]

    price = chosen["avg"]
    if price is None:
        price = chosen["max"]
    if price is None:
        price = chosen["min"]

    return price, chosen["date"], chosen["grade"]


def latest_price_for(
    html: str,
    spice: str,
    grade_preference: tuple[str, ...] = (),
) -> tuple[float | None, date | None, str | None]:
    """The most recently published price for a spice.

    Same shape as ``price_for``, but it picks the newest DATED row rather
    than the first match, so the answer does not depend on the order the
    rows arrive in. On the filtered table the Board returns a whole
    series, and the latest row is the one to publish.
    """
    rows = [
        row
        for row in parse_market_prices(html)
        if row["spice"].lower() == spice.lower()
    ]
    if not rows:
        return None, None, None

    preferred = grade_preference or GRADE_PREFERENCE.get(spice.lower(), ())
    candidates = rows
    for want in preferred:
        matching = [row for row in rows if want in row["grade"].lower()]
        if matching:
            candidates = matching
            break

    chosen = max(candidates, key=lambda row: row["date"])

    price = chosen["avg"]
    if price is None:
        price = chosen["max"]
    if price is None:
        price = chosen["min"]

    return price, chosen["date"], chosen["grade"]


def price_series_for(
    html: str,
    spice: str,
    grade_preference: tuple[str, ...] = (),
) -> list[tuple[date, float]]:
    """Every published price for a spice, oldest first.

    The Board's table is published per spice and per day, so the whole
    series is what a commodity's price history is made of. One price per
    day: the grade preference picks the one, exactly as it does for
    ``latest_price_for``.
    """
    rows = [
        row
        for row in parse_market_prices(html)
        if row["spice"].lower() == spice.lower()
    ]
    if not rows:
        return []

    preferred = grade_preference or GRADE_PREFERENCE.get(spice.lower(), ())
    candidates = rows
    for want in preferred:
        matching = [row for row in rows if want in row["grade"].lower()]
        if matching:
            candidates = matching
            break

    by_date: dict[date, float] = {}
    for row in candidates:
        price = row["avg"]
        if price is None:
            price = row["max"]
        if price is None:
            price = row["min"]
        if price is None:
            continue
        by_date[row["date"]] = price

    return sorted(by_date.items())


async def fetch_html(client, url: str, attempts: int = 3) -> str:
    """Fetch a Board page, retrying transient connection failures.

    The Board drops the first connection from a given address often
    enough that a single attempt fails regularly — the failure surfaces
    as a connect error rather than a timeout, so a longer budget does not
    help. Retrying here, instead of leaning on the scheduler's
    whole-scraper retry, keeps the source chain moving and the failure
    log clean.

    A refusal that asking again cannot change - a 4xx other than 408 and
    429 - is not retried: it would only spend the budget to arrive at the
    same answer.
    """
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            resp = await client.get(url, headers=HEADERS)
            resp.raise_for_status()
            return resp.text
        except Exception as exc:  # noqa: BLE001 — every failure mode here
            # is transient for this host: connect reset, connect timeout,
            # 5xx. The next attempt usually succeeds.
            last_error = exc
            logger.warning(
                f"Spices Board fetch attempt {attempt}/{attempts} failed "
                f"for {url}: {type(exc).__name__}: {exc}"
            )
            if is_permanent_http_error(exc):
                logger.warning(
                    f"Spices Board refused the request for {url} - "
                    f"asking again cannot change the answer"
                )
                break
            if attempt < attempts:
                await asyncio.sleep(3 * attempt)
    raise last_error  # type: ignore[misc]
