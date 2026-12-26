"""Quillby with its shops: the web shop of the lessons, and the 400 shops that the case studies add."""

from visuals import column, records, still

ORDERS, WEB_SALES, WEB_EACH = 40_000, 100_000, 10
SHOPS, RECEIPTS, LINES, EACH = 400, 250, 3, 5
lines = SHOPS * RECEIPTS * LINES
assert (SHOPS * RECEIPTS, lines, lines * EACH, WEB_SALES * WEB_EACH) == (100_000, 300_000, 1_500_000, 1_000_000)
PLACES, PRODUCTS = SHOPS + 2 + 1, 5_000
assert (PLACES, PLACES * PRODUCTS) == (403, 2_015_000)

still(
    "A normal day at Quillby, on the web and in the shops. The numbers are assumptions.",
    column(
        records(
            ["a day", "web shop", "400 shops"],
            [["orders", f"{ORDERS:,}", "—"], ["receipts", "—", f"{SHOPS * RECEIPTS:,}"], ["lines", f"{WEB_SALES:,}", f"{lines:,}"], ["revenue", "€1.0M", "€1.5M"]],
            focus="400 shops",
        ),
    ),
)
