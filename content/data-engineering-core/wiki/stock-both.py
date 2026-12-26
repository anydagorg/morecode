"""How many rows it takes to know all stock: from the movements alone, from both tables, from a snapshot."""

from visuals import bars, column, still

ROWS, MOVES, DAYS = 2_015_000, 500_000, 1_000
assert MOVES * DAYS == 500_000_000 and round((ROWS + MOVES) / 1e6, 1) == 2.5
assert round(MOVES * DAYS / ROWS) == 248

still(
    "Rows to read for the stock of every product in every place, after 1,000 days.",
    column(
        bars(
            ("Now, from the movements alone", MOVES * DAYS, "500M rows", "file"),
            ("Now, from last evening and today's movements", ROWS + MOVES, "up to 2.5M rows", "table", "now"),
            ("On one past evening, from its snapshot", ROWS, "2.0M rows", "table", "now"),
        )
    ),
)
