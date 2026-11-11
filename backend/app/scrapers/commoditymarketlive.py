"""Shared commoditymarketlive.com extraction.

commoditymarketlive.com is the fallback source that keeps a commodity
alive when its primary source refuses the hosting IP. KisanDeals answers
HTTP 403 from Render's datacenter addresses, which is what froze nutmeg
(turmeric and black pepper survived because they already had a fallback
here). The Spices Board page is a 1.5 MB document whose archive has to be
parsed, and it is slow enough to time out on a datacenter link.

The markup differs from page to page, so the extraction below is
deliberately multi-strategy: the structured price table first, then
progressively looser text scans. Every strategy is bounded by a
per-commodity price range so page furniture (dates, quantities, rupee
totals for other commodities) cannot be mistaken for the price.
"""

import logging
import re

from bs4 import BeautifulSoup

logger = logging.getLogger("spicikles.scraper.commoditymarketlive")

BASE_URL = "https://www.commoditymarketlive.com"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)

HEADERS = {"User-Agent": USER_AGENT}

# Candidate page paths per commodity. The site has moved commodities
# between path families before, so several are tried and the first one
# that answers 200 AND yields a parseable price wins. A path that 403s
# or 404s is skipped rather than failing the whole commodity.
#
# The paths were confirmed against the site's own /mandi-commodities
# index. Note that a commodity having a URL here does not mean it has
# data: /mandi-price/nutmeg resolves but renders an empty template with
# no price table, so CML cannot currently supply a nutmeg price.
PATHS: dict[str, tuple[str, ...]] = {
    "nutmeg": ("/mandi-price/nutmeg",),
    # /cardamom-price is the page that mirrors the Spices Board auction
    # figures (the same average and maximum it publishes), so it is
    # preferred over the mandi-price variant.
    "cardamom": ("/cardamom-price", "/mandi-price/cardamoms"),
    "turmeric": ("/mandi-price/turmeric",),
    "black pepper": ("/pepper-price/black-pepper",),
}

# Sanity bounds in ₹/kg. Rejecting outside these is what keeps a stray
# number on the page (a year, a lot count, a different commodity's
# price) from being published as the rate.
BOUNDS: dict[str, tuple[float, float]] = {
    "nutmeg": (50.0, 5000.0),
    "cardamom": (50.0, 20000.0),
    "turmeric": (20.0, 20000.0),
    "black pepper": (50.0, 20000.0),
}

_AMOUNT_RE = re.compile(r"(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)")
_NUMBER_RE = re.compile(r"\b(\d+(?:\.\d+)?)\b")
_FRACTIONAL_RE = re.compile(r"\b(\d+\.\d{1,2})\b")

_THOUSANDS_SEPARATOR_RE = re.compile(r"(?<=\d),(?=\d)")


def _normalize(text: str) -> str:
    """Drop thousands separators so a grouped price reads as one number.

    CML prints prices as "3,085.87". Without this, the word boundary in
    the number patterns matches *inside* the group and reads the tail of
    the number — "3,085.87" would yield 85.87 instead of 3085.87. Only
    commas between digits are removed, so "Kochi, India" is left intact.
    """
    return _THOUSANDS_SEPARATOR_RE.sub("", text)


def _in_bounds(value: float, low: float, high: float) -> bool:
    return low < value < high


def _amount_with_currency(text: str, low: float, high: float) -> float | None:
    """First ``Rs.``/``₹`` amount inside a plausible price range."""
    for match in _AMOUNT_RE.finditer(_normalize(text)):
        try:
            value = float(match.group(1))
        except ValueError:
            continue
        if _in_bounds(value, low, high):
            return value
    return None


def _fractional_number(text: str, low: float, high: float) -> float | None:
    """First number carrying decimals inside a plausible price range.

    A CML price cell shows two decimals (674.16, 197.03, 3085.87) while
    the lot counts, years and quantities on the same row do not, so a
    fractional amount is a far better price candidate than a bare integer.
    """
    for match in _FRACTIONAL_RE.finditer(_normalize(text)):
        try:
            value = float(match.group(1))
        except ValueError:
            continue
        if _in_bounds(value, low, high):
            return value
    return None


def _plain_number(text: str, low: float, high: float) -> float | None:
    """First bare number inside a plausible price range."""
    for match in _NUMBER_RE.finditer(_normalize(text)):
        try:
            value = float(match.group(1))
        except ValueError:
            continue
        if _in_bounds(value, low, high):
            return value
    return None


def _row_price(row_text: str, low: float, high: float) -> float | None:
    """The price in one table row, most reliable candidate first."""
    value = _amount_with_currency(row_text, low, high)
    if value is not None:
        return value
    value = _fractional_number(row_text, low, high)
    if value is not None:
        return value
    return _plain_number(row_text, low, high)


def _matching_rows(soup: BeautifulSoup, keyword: str) -> list[str]:
    """Text of every table row that names the commodity."""
    rows: list[str] = []
    for table in soup.find_all("table"):
        for row in table.find_all("tr"):
            cells = [c.get_text(strip=True) for c in row.find_all(["td", "th"])]
            if len(cells) < 2:
                continue
            row_text = " ".join(cells)
            if keyword in row_text.lower():
                rows.append(row_text)
    return rows


def extract_price(html: str, commodity: str) -> float | None:
    """Price per kg from a CML commodity page, or None when absent.

    ``commodity`` is matched case-insensitively against the page text; it
    is also the key used to look up the price bounds.
    """
    low, high = BOUNDS.get(commodity, (20.0, 20000.0))
    keyword = commodity.lower()
    soup = BeautifulSoup(html, "lxml")

    # Strategy 1 — the price table. CML lists the same commodity for
    # several origins, and the India row is the one this platform
    # publishes; the proven black-pepper parser filters for it the same
    # way. Rows naming India are preferred, and any matching row is used
    # only when no Indian row exists.
    rows = _matching_rows(soup, keyword)
    if rows:
        india_rows = [row for row in rows if "india" in row.lower()]
        for row_text in india_rows or rows:
            value = _row_price(row_text, low, high)
            if value is not None:
                return value

    # Strategy 2 — a dedicated price element.
    price_el = soup.select_one(
        "[class*='price'], [class*='Price'], #price, .rate, .amount"
    )
    if price_el:
        text = price_el.get_text(strip=True)
        value = _amount_with_currency(text, low, high)
        if value is None:
            value = _fractional_number(text, low, high)
        if value is None:
            value = _plain_number(text, low, high)
        if value is not None:
            return value

    # Strategy 3 — the text following the commodity keyword.
    raw_text = soup.get_text(" ", strip=True)
    lowered = raw_text.lower()
    index = lowered.find(keyword)
    if index != -1:
        section = raw_text[index : index + 500]
        value = _amount_with_currency(section, low, high)
        if value is None:
            value = _fractional_number(section, low, high)
        if value is not None:
            return value

    # Strategy 4 — any marked amount on the page.
    value = _amount_with_currency(raw_text, low, high)
    if value is not None:
        return value

    return None


def candidate_urls(commodity: str) -> list[str]:
    """Absolute URLs to try for a commodity, most likely first."""
    return [f"{BASE_URL}{path}" for path in PATHS.get(commodity, ())]
