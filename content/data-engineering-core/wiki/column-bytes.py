"""What three questions read of the sales table: every column in a row store, only theirs in a column store."""

from visuals import bars, column, still

SALES, COLUMNS, VALUE = 100_000_000, 20, 8  # rows, columns, and assumed bytes for each value
READS = 1_000_000_000  # bytes a second, assumed
whole = SALES * COLUMNS * VALUE
three, one = whole * 3 // COLUMNS, whole // COLUMNS
assert (whole, three, one) == (16_000_000_000, 2_400_000_000, 800_000_000)
assert whole / READS == 16 and one / READS < 1

still(
    "100 million sales. At 1 GB a second, that is 16 seconds against less than one.",
    column(
        bars(
            ("Row store, either sum (20 columns)", whole / 1e9, "16 GB", "database"),
            ("Column store, sum by day and country (3 columns)", three / 1e9, "2.4 GB", "table", "now"),
            ("Column store, items sold (1 column)", one / 1e9, "0.8 GB", "table", "now"),
        )
    ),
)
