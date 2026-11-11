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
from datetime import date, datetime

from bs4 import BeautifulSoup

logger = logging.getLogger("spicikles.scraper.spicesboard")

CURRENT_MARKET_PRICE_URL = (
    "https://www.indianspices.com/marketing/price/domestic/current-market-price.html"
)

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


async def fetch_html(client, url: str, attempts: int = 3) -> str:
    """Fetch a Board page, retrying transient connection failures.

    The Board drops the first connection from a given address often
    enough that a single attempt fails regularly — the failure surfaces
    as a connect error rather than a timeout, so a longer budget does not
    help. Retrying here, instead of leaning on the scheduler's
    whole-scraper retry, keeps the source chain moving and the failure
    log clean.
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
            if attempt < attempts:
                await asyncio.sleep(3 * attempt)
    raise last_error  # type: ignore[misc]
