"""Where the data comes from, and how much a normal day of the shops is."""

from visuals import column, records, still

SHOPS, TILLS, RECEIPTS, LINES, EACH, DAYS = 400, 2, 250, 3, 5, 1_000  # tills and receipts for a shop, lines for a receipt, € for a line
receipts, lines = SHOPS * RECEIPTS, SHOPS * RECEIPTS * LINES
assert (SHOPS * TILLS, receipts, lines, lines * EACH) == (800, 100_000, 300_000, 1_500_000)
assert lines * DAYS == 300_000_000
assert 250 * SHOPS == 100_000  # inks in Ink week, in every shop
COLUMNS, VALUE = 10, 8
assert lines * DAYS * COLUMNS * VALUE == 24e9

still(
    "Three small lists, and one table that grows by 300,000 rows a day. All numbers are assumptions.",
    column(
        records(["from", "tells", "rows"], [["800 tills", "what was sold", f"{lines:,}"], ["products", "its category", "5,000"], ["shops", "town, country", SHOPS], ["offer plan", "what, where", "100,000"]], now=0),
        title="Four sources",
        note="For the tills, rows a day. For the offer plan, Ink week: 250 inks in 400 shops.",
    ),
    column(
        records(["a normal day", "how much"], [["receipts", f"{receipts:,}"], ["lines", f"{lines:,}"], ["revenue", "€1.5M"], ["kept", "1,000 days"], ["lines kept", "300M, 24 GB"]]),
        title="The shops",
        note="250 receipts a shop, 3 lines each, €5 a line.",
    ),
)
