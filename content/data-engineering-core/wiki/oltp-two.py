"""One order found by its key, and one sum that needs every sale."""

from visuals import column, records, still

ORDERS, SALES = 40_000 * 1_000, 40_000 * 1_000 * 5 // 2
assert (ORDERS, SALES) == (40_000_000, 100_000_000)
SHOWN = [("pen", 30), ("ink", 8), ("pad", 12)]  # the sales of order 1042

still(
    "Two questions about Quillby: one order, found by its number, and a sum that needs every sale.",
    column(
        records(["order", "status"], [["1041", "shipped"], ["1042", "paid"], ["1043", "paid"]], now=1),
        title="Show order 1042",
        note=f"An index finds it: 1 row read, of {ORDERS // 1_000_000} million orders.",
    ),
    column(
        records(
            ["order", "item", "revenue"],
            [["1042", name, f"€{money}"] for name, money in SHOWN] + [["…", f"{SALES - len(SHOWN):,} more", "…"]],
            now=list(range(len(SHOWN) + 1)),
        ),
        title="Add up all revenue",
        note=f"Every sale is read: all {SALES // 1_000_000} million rows.",
    ),
)
