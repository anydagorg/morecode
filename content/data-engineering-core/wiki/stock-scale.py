"""How many rows a snapshot of all stock has, how many movements a day brings, and how little changes."""

from visuals import bars, column, still

SHOPS, WAREHOUSES, ROAD, PRODUCTS, DAYS = 400, 2, 1, 5_000, 1_000
places = SHOPS + WAREHOUSES + ROAD
rows = places * PRODUCTS
assert (places, rows) == (403, 2_015_000)
SHOP_LINES, WEB_SALES, TRANSFERS = 300_000, 100_000, 25_000  # a transfer line is four movements
moves = SHOP_LINES + WEB_SALES + 4 * TRANSFERS
assert moves == 500_000
CHANGED = 200_000  # an assumption: how many of the rows are not as they were the evening before
assert round(CHANGED / rows, 2) == 0.10
assert rows * DAYS == 2_015_000_000 and rows * DAYS * 4 * 8 == 64.48e9
assert moves * DAYS == 500_000_000

still(
    "One day of stock. That 200,000 of the rows change is an assumption: 1 in 10.",
    column(
        bars(
            ("Rows in one evening's snapshot", rows, "2,015,000 rows", "table"),
            ("Movements on that day", moves, "500,000 rows", "file"),
            ("Rows that differ from the evening before", CHANGED, "200,000 rows", "table", "now"),
        )
    ),
)
