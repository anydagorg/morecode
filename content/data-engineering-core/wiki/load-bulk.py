"""One day's 100,000 sales written one row a statement, 1,000 rows a statement, and in one load,
where each statement costs 10 ms whatever it holds and each row 10 µs."""

from visuals import bars, column, still

ROWS = 100_000
STATEMENT, ROW = 0.010, 0.000_010  # seconds, both assumed


def seconds(at_a_time):
    return ROWS / at_a_time * STATEMENT + ROWS * ROW


one, thousand, bulk = seconds(1), seconds(1_000), seconds(ROWS)
assert round(one / 60) == 17 and round(thousand) == 2 and round(bulk) == 1

still(
    "Time to write 100,000 sales, if a statement costs 10 ms and each row in it 10 µs more.",
    column(
        bars(
            ("1 row per statement", one, "17 minutes", None, "bad"),
            ("1,000 rows per statement", thousand, "2 seconds"),
            ("all in one load", bulk, "1 second", None, "done"),
        )
    ),
)
