"""Rate-source parsing tests.

These cover the two defects behind the frozen/flat rate chart:

* the Spices Board scraper averaged the ten most recent auction rows, which
  span several days, and published that blend as a single live rate; and
* a commodity whose series held one point rendered as nothing at all.
"""

from datetime import date

from bs4 import BeautifulSoup

from app.scrapers import kisandeals
from app.scrapers.spices_board_scraper import (
    extract_archive_records,
    latest_auction_day_prices,
    latest_table_day_prices,
)

# The record shape the Spices Board archive page embeds, verbatim.
ARCHIVE_HTML = """
<script>
var rows = [
  {"id":"5800","auctioneer":"IDUKKI MAHILA","auction_date":"2026-10-13",
   "no_of_lots":"100","total_qty_arrived":"1000","qty_sold":"900",
   "maxprice":"3200.00","avgprice":"3000.00","minprice":"2800.00"},
  {"id":"5801","auctioneer":"RNS SPICES","auction_date":"2026-10-13",
   "no_of_lots":"100","total_qty_arrived":"1000","qty_sold":"900",
   "maxprice":"3300.00","avgprice":"3100.00","minprice":"2900.00"},
  {"id":"5898","auctioneer":"RNS SPICES","auction_date":"2026-10-17",
   "no_of_lots":"380","total_qty_arrived":"117852.2","qty_sold":"109824",
   "maxprice":"3734.00","avgprice":"3056.77","minprice":"2602.00"},
  {"id":"5899","auctioneer":"The Kerala Cardamom","auction_date":"2026-10-17",
   "no_of_lots":"306","total_qty_arrived":"122782.5","qty_sold":"116495.5",
   "maxprice":"3658.00","avgprice":"3067.36","minprice":"2424.00"}
];
var noise = {"auctioneer": "no id, ignored"};
</script>
"""


class TestSpicesBoardArchive:
    def test_records_require_an_auction_date(self):
        records = extract_archive_records(ARCHIVE_HTML)
        assert len(records) == 4
        assert {r["auction_date"] for r in records} == {"2026-10-13", "2026-10-17"}

    def test_latest_day_only_is_used(self):
        """The blend across days was the bug: 13 Oct must not leak into 17 Oct."""
        result = latest_auction_day_prices(extract_archive_records(ARCHIVE_HTML))

        assert result is not None
        auction_date, avg_price, max_price = result
        assert auction_date == "2026-10-17"
        # Mean of the 17 Oct auctioneers only (3056.77, 3067.36), not a blend
        # with 13 Oct that would land near 2556.
        assert avg_price == 3062.07
        assert max_price == 3696.0

    def test_no_usable_records(self):
        assert latest_auction_day_prices([]) is None
        assert (
            latest_auction_day_prices(
                [{"auction_date": "2026-10-17", "avgprice": "n/a"}]
            )
            is None
        )


# The visible table on the same page, trimmed to three rows across two days.
TABLE_HTML = """
<html><body>
<table><tr><th>Auctioneer</th><td>x</td></tr></table>
<table>
  <tr>
    <th>Sno</th><th>Date of Auction</th><th>Auctioneer</th><th>No.of Lots</th>
    <th>Total Qty Arrived (Kgs)</th><th>Qty Sold (Kgs)</th>
    <th>MaxPrice (Rs./Kg)</th><th>MinPrice (Rs./Kg)</th><th>Avg.Price (Rs./Kg)</th>
  </tr>
  <tr><td>1</td><td>17-Oct-2026</td><td>IDUKKI MAHILA</td><td>247</td><td>67393.1</td>
      <td>63708.4</td><td>3831.00</td><td>2522.00</td><td>3050.16</td></tr>
  <tr><td>2</td><td>17-Oct-2026</td><td>RNS SPICES</td><td>380</td><td>117852.2</td>
      <td>109824</td><td>3734.00</td><td>2602.00</td><td>3056.77</td></tr>
  <tr><td>3</td><td>16-Oct-2026</td><td>The Kerala Car</td><td>306</td><td>122782.5</td>
      <td>116495.5</td><td>3658.00</td><td>2424.00</td><td>3067.36</td></tr>
</table>
</body></html>
"""


class TestSpicesBoardTableFallback:
    def test_newest_auction_day_only(self):
        result = latest_table_day_prices(BeautifulSoup(TABLE_HTML, "lxml"))

        assert result is not None
        auction_date, avg_price, max_price = result
        assert auction_date == "2026-10-17"
        # The mean of the Avg column for 17 Oct. Reading the Min column (index
        # 7) instead would give 2562.0, and blending in 16 Oct would pull it
        # further off — both were live defects.
        assert avg_price == 3053.47
        assert max_price == 3782.5

    def test_missing_table(self):
        assert latest_table_day_prices(BeautifulSoup("<html></html>", "lxml")) is None


# A KisanDeals page: per-quintal history table plus a per-kg headline.
KISANDEALS_HTML = """
<html><head><title>Turmeric (Haldi) Price Today: &#8377;16,800/Qtl (&#8377;168/kg), 17 Oct</title></head>
<body>
  <h1>Turmeric Price Today: &#8377;16,800/Qtl (&#8377;168/kg)</h1>
  <table>
    <tr><td>Date</td><td>Avg &#8377;</td><td>Min &#8377;</td><td>Max &#8377;</td><td>Change</td></tr>
    <tr><td>17/10/2026</td><td>&#8377;16,800</td><td>&#8377;15,000</td><td>&#8377;18,000</td><td>&#8377;100</td></tr>
    <tr><td>16/10/2026</td><td>&#8377;18,909</td><td>&#8377;16,000</td><td>&#8377;20,000</td><td>&#8377;-2,109</td></tr>
    <tr><td>15/10/2026</td><td>&#8377;17,601</td><td>&#8377;15,500</td><td>&#8377;19,000</td><td>&#8377;1,522</td></tr>
  </table>
</body></html>
"""


class TestKisanDeals:
    def test_headline_price_is_per_kg(self):
        assert kisandeals.extract_price(KISANDEALS_HTML, "turmeric") == 168.0

    def test_history_converts_quintal_to_kg(self):
        history = kisandeals.extract_history(KISANDEALS_HTML)

        assert history == [
            (date(2026, 10, 15), 176.01),
            (date(2026, 10, 16), 189.09),
            (date(2026, 10, 17), 168.0),
        ]

    def test_duplicate_dates_keep_the_first_value(self):
        html = """
        <table>
          <tr><td>17/10/2026</td><td>&#8377;16,800</td></tr>
          <tr><td>17/10/2026</td><td>&#8377;99,999</td></tr>
        </table>
        """
        assert kisandeals.extract_history(html) == [(date(2026, 10, 17), 168.0)]

    def test_quintal_figure_is_never_read_as_a_kilogram_price(self):
        """A page with only a quintal headline yields nothing rather than ₹315,000/kg."""
        html = "<html><body><div>Cardamom &#8377;315,000/Qtl</div></body></html>"
        assert kisandeals.extract_price(html, "cardamom") is None

    def test_page_without_a_price(self):
        assert (
            kisandeals.extract_price("<html><body>nope</body></html>", "turmeric")
            is None
        )
        assert kisandeals.extract_history("<html><body>nope</body></html>") == []
