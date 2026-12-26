"""The order number: a dimension of its own would hold nothing but the number, so it stays in the fact."""

from visuals import column, records, still

LINES = [("pen", 30), ("ink", 8), ("pad", 12)]
ORDERS, DAYS = 40_000, 1_000
assert ORDERS * DAYS == 40_000_000 and sum(money for _, money in LINES) == 50

still(
    "The day, the customer and the offer have tables of their own. Of the order, only its number is left.",
    column(
        records(["order_key", "order_number"], [["1", "1042"], ["2", "1043"], ["…", "…"]]),
        title="An order dimension", note="40M rows that say nothing about an order.",
    ),
    column(
        records(["order_number", "product", "revenue"], [["1042", name, f"€{money}"] for name, money in LINES], now=[0, 1, 2]),
        title="The number in the fact", note="It groups three sales: one order of €50.",
    ),
)
