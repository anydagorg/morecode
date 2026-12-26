"""Three sales, one of them to a guest: the join loses it, unless the dimension has a row for it."""

from visuals import column, records, still

CUSTOMERS = {7: "Ben", 8: "Ana"}
SALES = [(8, 15), (7, 8), (None, 3)]
UNKNOWN = -1


def join(customers, sales):
    """What an inner join on the customer gives."""
    return [(customers[key], money) for key, money in sales if key in customers]


lost = join(CUSTOMERS, SALES)
kept = join(CUSTOMERS | {UNKNOWN: "Unknown"}, [(UNKNOWN if key is None else key, money) for key, money in SALES])
assert sum(money for _, money in lost) == 23 and sum(money for _, money in kept) == 26


def side(rows, total, title, note, **marks):
    return column(records(["key", "customer", "revenue"], [*rows, ["", "SUM", f"€{total}"]], **marks), title=title, note=note)


still(
    "Someone buys a pad for €3 without an account. The report joins `sales` with `customer`.",
    side([["8", "Ana", "€15"], ["7", "Ben", "€8"], ["empty", "—", "€3"]], 23, "No key", "The join finds no customer and drops the sale.", bad=[2, 3], notes={2: "lost", 3: "€3 short"}),
    side([["8", "Ana", "€15"], ["7", "Ben", "€8"], [str(UNKNOWN), "Unknown", "€3"]], 26, "A key for \"unknown\"", "The dimension has a row for it, so every sale stays.", now=2, done=3),
)
