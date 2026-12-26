"""The rows kept for 1,000 days of stock in three ways."""

from visuals import bars, column, still

ROWS, CHANGED, DAYS, RECENT = 2_015_000, 200_000, 1_000, 100
daily = ROWS * DAYS
ranges = ROWS + CHANGED * DAYS
mixed = ROWS * RECENT + ROWS + CHANGED * (DAYS - RECENT)
assert (round(daily / 1e6), round(ranges / 1e6), round(mixed / 1e6)) == (2_015, 202, 384)
assert round(daily / mixed, 1) == 5.3 and round(daily / ranges) == 10

still(
    "Rows kept for 1,000 days, if 200,000 of them change each day.",
    column(
        bars(
            ("A row for every evening", daily, "2.0 billion rows", "table"),
            ("100 days of evenings, and ranges before them", mixed, "0.4 billion rows", "table", "now"),
            ("Ranges for all 1,000 days", ranges, "0.2 billion rows", "table"),
        )
    ),
)
