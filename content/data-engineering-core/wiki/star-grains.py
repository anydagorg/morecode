"""Rows of two grains in one table: the sum of order 1042 comes out twice as high."""

from visuals import records, step

LINES = [("pen", 30), ("ink", 8), ("pad", 12)]
TOTAL = sum(money for _, money in LINES)
assert TOTAL == 50 and TOTAL + TOTAL == 100
COLS = ["order", "product", "revenue"]


def shown(last, answer, **marks):
    """The three products of the order, the row of the whole order, and the sum a report gets."""
    return records(COLS, [["1042", name, f"€{money}"] for name, money in LINES] + [last, ["", "SUM", answer]], focus="revenue", **marks)


whole = ["1042", "(all)", f"€{TOTAL}"]
nothing = ["—", "—", "—"]
step("Order 1042 has three products, so it has **three rows**. They add up to €50.", shown(nothing, f"€{TOTAL}", now=[0, 1, 2], notes={3: "no row yet"}))
step("Someone adds a fourth row with the **total of the order**, to have it at hand.", shown(whole, "?", now=3, notes={3: "another grain"}))
step(
    "A report adds up `revenue`. Every euro is in there **twice**: €100 for an order of €50.",
    shown(whole, f"€{2 * TOTAL}", bad=3, notes={3: "counted again", 4: "should be €50"}),
)
step(
    "Give the table **one grain** and take the total out. Now the sum is right.",
    shown(nothing, f"€{TOTAL}", done=4, notes={3: "row removed"}),
)
