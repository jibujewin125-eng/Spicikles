"""Shared KisanDeals mandi-price extraction.

KisanDeals publishes one page per commodity containing:

* a headline price in rupees per kilogram (``₹647/kg``), and
* a dated history table ``Date | Avg ₹ | Min ₹ | Max ₹ | Change`` whose
  amounts are quoted per quintal.

The headline extraction below is the one already proven in production on
Nutmeg — it reproduces the stored live rate exactly — so turmeric and black
pepper reuse it rather than carrying their own copies.
"""

import logging
import re
from datetime import date, datetime
from html import unescape

from bs4 import BeautifulSoup

logger = logging.getLogger("spicikles.scraper.kisandeals")

BASE_URL = "https://www.kisandeals.com/mandiprices/{slug}/ALL/ALL"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)

HEADERS = {"User-Agent": USER_AGENT}

# "₹647/kg" or "647 ₹/kg"
PRICE_PATTERNS = (
    r"(?:Rs\.?|₹)\s*(\d+(?:\.\d+)?)\s*(?:/|per\s)?kg",
    r"(\d+(?:\.\d+)?)\s*(?:Rs\.?|₹)\s*(?:/|per\s)?kg",
)

HISTORY_DATE_FORMAT = "%d/%m/%Y"

# History amounts are per quintal; the rest of the platform works per kg.
QUINTAL_TO_KG = 100.0

# Tags scanned by the keyword-scoped fallback, mirroring the Nutmeg scraper.
_FALLBACK_TAGS = ("div", "span", "strong", "td", "h1", "h2", "h3", "h4")


def url_for(slug: str) -> str:
    return BASE_URL.format(slug=slug)


def _parse_amount(text: str) -> float | None:
    """``"₹64,700"`` -> ``64700.0``. Returns None when there is no number."""
    cleaned = re.sub(r"[^\d.]", "", text.replace(",", ""))
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def _parse_day(text: str) -> date | None:
    # DTZ007: input is a pure date string (DD/MM/YYYY) with no timezone
    # information; converting to date (not datetime) keeps it timezone-independent.
    try:
        return datetime.strptime(text.strip(), HISTORY_DATE_FORMAT).date()  # noqa: DTZ007
    except ValueError:
        return None


def extract_price(
    html: str,
    keyword: str,
    min_price: float = 50.0,
    max_price: float = 5000.0,
) -> float | None:
    """Headline price per kg, or None when the page carries no usable value."""
    # The rupee sign arrives either raw or as &#8377; depending on the page.
    text = unescape(html)

    for pattern in PRICE_PATTERNS:
        for match in re.finditer(pattern, text, re.IGNORECASE):
            value = float(match.group(1))
            if min_price < value < max_price:
                return value

    soup = BeautifulSoup(html, "lxml")
    for tag in soup.find_all(list(_FALLBACK_TAGS)):
        text = tag.get_text(strip=True)
        if keyword in text.lower() and ("rs" in text.lower() or "₹" in text):
            match = re.search(r"(\d+(?:\.\d+)?)", text.replace(",", ""))
            if match:
                value = float(match.group(1))
                if min_price < value < max_price:
                    return value

    return None


def extract_history(html: str) -> list[tuple[date, float]]:
    """Dated rows from the history table, converted from ₹/quintal to ₹/kg."""
    soup = BeautifulSoup(html, "lxml")
    by_date: dict[date, float] = {}

    for table in soup.find_all("table"):
        for row in table.find_all("tr"):
            cells = [cell.get_text(strip=True) for cell in row.find_all(["th", "td"])]
            if len(cells) < 2:
                continue
            day = _parse_day(cells[0])
            if day is None:
                continue
            quintal_price = _parse_amount(cells[1])
            if quintal_price is None or quintal_price <= 0:
                continue
            by_date.setdefault(day, round(quintal_price / QUINTAL_TO_KG, 2))

    return sorted(by_date.items())
