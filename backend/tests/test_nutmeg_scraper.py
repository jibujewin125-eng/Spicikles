"""Nutmeg scraper unit tests.

The defect these guard against is subtle and was invisible in the logs:
the Spices Board's "current market price" table renders only the rows
for the LATEST published date when it is fetched unfiltered. A spice the
Board published on another day is therefore invisible on that page, and
the scraper - which fetched the unfiltered page and then looked for
nutmeg in it - read that invisibility as "the Board has no nutmeg
price". Nutmeg failed whenever another spice happened to be fresher,
which is what made it look random.

Both pages used here were captured verbatim from the Board's server:

* ``fixtures/board_market_prices.html`` - the Board's own filter applied
  (``?filterSpice=Nutmeg&dateFrom=2026-10-15&dateTo=2026-11-14``), which
  returns the spice's whole published series: 38 nutmeg rows from
  2026-10-15 to 2026-11-09, two grades each day.
* ``fixtures/board_market_prices_unfiltered.html`` - the same page with no
  filter, captured on 13-Nov-2026, when the Board had published pepper
  but not nutmeg: two rows, zero nutmeg. This is the page the scraper
  used to fetch and read as "no nutmeg price".

The tests pin that behaviour:

* the filtered request is the one that is made;
* the newest published row is the one that is published, with its own
  market date - not the first row in the table;
* an empty series is "no new data published", which keeps the last known
  rate and is NOT a failure - no error row, no retry;
* a refusal that asking again cannot change is reported as permanent, so
  the retry loop stops instead of asking three times.
"""

import contextlib
from datetime import date
from pathlib import Path
from unittest import mock

import httpx

from app.scrapers import nutmeg_scraper
from app.scrapers.nutmeg_scraper import NutmegScraper
from app.scrapers.spicesboard import (
    current_market_price_url,
    latest_price_for,
    lookback_window,
    price_for,
)

FIXTURES = Path(__file__).parent / "fixtures"


def _read(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


# The Board's filtered table: nutmeg's whole published series.
FILTERED_BOARD_PAGE = _read("board_market_prices.html")

# The Board's unfiltered table, captured on a day it published pepper
# but not nutmeg: no nutmeg row at all.
UNFILTERED_BOARD_PAGE = _read("board_market_prices_unfiltered.html")


class _FakeResponse:
    def __init__(self, status_code: int = 200, text: str = ""):
        self.status_code = status_code
        self.text = text

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            request = httpx.Request("GET", "https://example.test/")
            response = httpx.Response(self.status_code, request=request)
            raise httpx.HTTPStatusError(
                f"HTTP {self.status_code}", request=request, response=response
            )


class _FakeClient:
    """Stands in for the httpx client the scraper builds for itself."""

    def __init__(self, responses: dict | None = None, default=None, first=None):
        self.responses = responses or {}
        self.default = default if default is not None else _FakeResponse(200, "")
        # The answer to the FIRST request, when the order matters more
        # than the URL.
        self.first = first
        self._seen = 0
        self.requested: list[str] = []

    async def get(self, url, headers=None):
        self.requested.append(url)
        self._seen += 1
        if self.first is not None and self._seen == 1:
            return self.first
        for fragment, response in self.responses.items():
            if fragment in url:
                return response
        return self.default


class _ClientContext:
    def __init__(self, client):
        self.client = client

    async def __aenter__(self):
        return self.client

    async def __aexit__(self, *exc_info):
        return False


@contextlib.contextmanager
def _using(client):
    """Make the scraper build ``client`` instead of a real httpx client."""
    with mock.patch.object(
        nutmeg_scraper, "AsyncClient", return_value=_ClientContext(client)
    ):
        yield


def _scraper(monkeypatch, *, kept: bool = True):
    """A scraper whose database work is observed instead of performed."""
    scraper = NutmegScraper()
    calls: dict = {"published": [], "kept": 0, "failures": [], "series": []}

    async def _publish(db, price, market_date, source_url, series=None, window=None):
        calls["published"].append((price, market_date, source_url))
        calls["series"].append((series, window))

    async def _keep_last_known(db):
        calls["kept"] += 1
        return kept

    async def _record_failure(db, error_type, message):
        calls["failures"].append((error_type, message))

    monkeypatch.setattr(scraper, "_publish", _publish)
    monkeypatch.setattr(scraper, "_keep_last_known", _keep_last_known)
    monkeypatch.setattr(scraper, "record_failure", _record_failure)
    return scraper, calls


# ---------------------------------------------------------------------------
# The request itself
# ---------------------------------------------------------------------------


def test_the_filtered_url_carries_the_spice_and_the_window():
    url = current_market_price_url("Nutmeg", date(2026, 10, 15), date(2026, 11, 14))
    assert url.startswith(
        "https://www.indianspices.com/marketing/price/domestic/current-market-price.html?"
    )
    assert "filterSpice=Nutmeg" in url
    assert "dateFrom=2026-10-15" in url
    assert "dateTo=2026-11-14" in url


def test_the_window_is_the_last_thirty_days():
    start, end = lookback_window(30, today=date(2026, 11, 14))
    assert end == date(2026, 11, 14)
    assert start == date(2026, 10, 15)


async def test_the_scraper_asks_for_the_filtered_table(monkeypatch):
    """The whole defect in one assertion: the request must carry the filter."""
    client = _FakeClient(default=_FakeResponse(200, FILTERED_BOARD_PAGE))
    scraper, calls = _scraper(monkeypatch)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "success"
    assert len(client.requested) == 1
    assert "filterSpice=Nutmeg" in client.requested[0]


# ---------------------------------------------------------------------------
# Parsing the published series
# ---------------------------------------------------------------------------


def test_the_unfiltered_page_carries_no_nutmeg():
    """The trap the scraper used to fall into, pinned so it stays visible.

    Captured from the Board on 13-Nov-2026: the unfiltered table showed
    the rows for that date only - pepper - and no nutmeg anywhere.
    """
    assert latest_price_for(UNFILTERED_BOARD_PAGE, "nutmeg") == (None, None, None)
    assert price_for(UNFILTERED_BOARD_PAGE, "nutmeg") == (None, None, None)


def test_the_filtered_page_carries_the_whole_series():
    price, market_date, grade = latest_price_for(FILTERED_BOARD_PAGE, "nutmeg")
    assert price is not None
    assert market_date == date(2026, 11, 9)
    # "Without Shell" is the kernel - the grade the market rate has always
    # used. "With Shell" is the dried shell, a lower-value byproduct.
    assert grade == "Without Shell"


def test_the_newest_published_row_wins():
    """Not the first row in the table - the newest one.

    The Board's filtered table is ordered oldest first. Taking the first
    match published 15-Oct's price of Rs.595 as though it were today's,
    a month out of date, without any visible sign of it.
    """
    price, market_date, grade = latest_price_for(FILTERED_BOARD_PAGE, "nutmeg")
    assert price == 615.0
    assert market_date == date(2026, 11, 9)

    stale_price, stale_date, _ = price_for(FILTERED_BOARD_PAGE, "nutmeg")
    assert stale_date == date(2026, 10, 15)
    assert stale_price != price


async def test_a_published_price_carries_its_own_market_date(monkeypatch):
    client = _FakeClient(default=_FakeResponse(200, FILTERED_BOARD_PAGE))
    scraper, calls = _scraper(monkeypatch)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "success"
    assert len(calls["published"]) == 1
    price, market_date, source_url = calls["published"][0]
    assert price == 615.0
    assert market_date == date(2026, 11, 9)
    assert "filterSpice=Nutmeg" in source_url


async def test_the_whole_published_series_is_handed_over(monkeypatch):
    """The history is written from the Board, not from the old source.

    The price history used to hold KisanDeals' frozen Rs.647 while the
    live rate was the Board's Rs.615 - the application contradicting
    itself. The scraper therefore hands the whole published series over
    with the rate.
    """
    client = _FakeClient(default=_FakeResponse(200, FILTERED_BOARD_PAGE))
    scraper, calls = _scraper(monkeypatch)

    with _using(client):
        await scraper.run()

    series, window = calls["series"][0]
    assert series, "the published series must be handed over with the rate"
    assert series[-1] == (date(2026, 11, 9), 615.0)
    assert series[0] == (date(2026, 10, 15), 595.0)
    # One price per published day.
    assert len(series) == len({day for day, _ in series})
    assert window is not None
    # The window is the last thirty days, whichever day the suite runs on.
    assert (window[1] - window[0]).days == 30


# ---------------------------------------------------------------------------
# "No new data" is not a failure
# ---------------------------------------------------------------------------


async def test_an_empty_series_keeps_the_last_known_rate(monkeypatch):
    """The Board published nothing in the short window - keep the last rate.

    The wide window still carries nutmeg, which is what tells a quiet
    publisher apart from a broken filter.
    """
    client = _FakeClient(
        # The Board is asked for the short window first, so the first
        # answer is the one that comes back empty. Matching on the
        # window's dates would tie the test to the day it runs.
        first=_FakeResponse(200, UNFILTERED_BOARD_PAGE),
        responses={"kisandeals": _FakeResponse(403)},
        default=_FakeResponse(200, FILTERED_BOARD_PAGE),
    )
    scraper, calls = _scraper(monkeypatch, kept=True)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "no_new_data"
    assert calls["kept"] == 1
    assert calls["published"] == []
    assert calls["failures"] == [], "no new data must not be recorded as a failure"
    assert "permanent" not in result, "no new data must not trigger the retry loop"


async def test_an_empty_series_in_every_window_is_a_broken_filter(monkeypatch):
    """No nutmeg in six months means the filter is broken, not the Board.

    The Board has published nutmeg on most days since April 2025, so a
    window this wide coming back empty says the request was not filtered
    the way we think it was. Reporting that as "no new data" would freeze
    the price silently and make a working scraper look alive.
    """
    client = _FakeClient(default=_FakeResponse(200, UNFILTERED_BOARD_PAGE))
    scraper, calls = _scraper(monkeypatch, kept=True)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "failed"
    assert result["permanent"] is False
    assert calls["kept"] == 0
    assert len(calls["failures"]) == 1


async def test_a_page_without_the_price_table_is_a_failure(monkeypatch):
    """The page no longer looks like the page we know how to read.

    The table is present even when the filter matched nothing, so its
    absence means the page changed - which is a broken scraper, and must
    never be mistaken for a publisher that has gone quiet.
    """
    client = _FakeClient(default=_FakeResponse(200, "<html><body>hello</body></html>"))
    scraper, calls = _scraper(monkeypatch, kept=True)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "failed"
    assert calls["kept"] == 0
    assert len(calls["failures"]) == 1


async def test_an_empty_series_with_nothing_stored_is_a_failure(monkeypatch):
    """No rate and no new one: that is a real problem, not a quiet day."""
    client = _FakeClient(default=_FakeResponse(200, UNFILTERED_BOARD_PAGE))
    scraper, calls = _scraper(monkeypatch, kept=False)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "failed"
    assert len(calls["failures"]) == 1
    error_type, message = calls["failures"][0]
    assert error_type == "fetch_error"
    assert "nutmeg" in message


# ---------------------------------------------------------------------------
# Permanent vs transient
# ---------------------------------------------------------------------------


async def test_a_refusal_from_every_source_is_permanent(monkeypatch):
    """A 403/500 cannot be answered by asking again - do not try three times."""
    refused = _FakeResponse(403, "Forbidden")
    client = _FakeClient(default=refused)
    scraper, calls = _scraper(monkeypatch)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "failed"
    assert result["permanent"] is True
    assert len(calls["failures"]) == 1
    assert "403" in calls["failures"][0][1]


async def test_a_network_failure_is_not_permanent(monkeypatch):
    """A dropped connection is worth another try."""
    client = _FakeClient(default=_FakeResponse(200, ""))
    client.get = mock.AsyncMock(side_effect=httpx.ConnectError("connection reset"))
    scraper, calls = _scraper(monkeypatch)

    with _using(client):
        result = await scraper.run()

    assert result["scrape_status"] == "failed"
    assert result["permanent"] is False
    assert len(calls["failures"]) == 1
