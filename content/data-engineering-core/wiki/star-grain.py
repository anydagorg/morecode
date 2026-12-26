"""The same sales kept at three grains, and what each of them can no longer tell."""

from visuals import column, records, still

LINES = [("pen", 30), ("ink", 8), ("pad", 12)]
ORDER = sum(money for _, money in LINES)
DAYS, ORDERS, SALES, EACH = 1_000, 40_000, 100_000, 10  # days kept, orders and sales a day, € a sale on average
assert (ORDER, SALES * EACH, SALES * DAYS, ORDERS * DAYS) == (50, 1_000_000, 100_000_000, 40_000_000)

still(
    "Order 1042 at three grains. Only the finest still knows what was in it.",
    column(
        records(["order", "item", "€"], [["1042", name, money] for name, money in LINES], now=1),
        title="A row for each product in an order", note="100M rows. By product, customer, order or day.",
    ),
    column(records(["order", "€"], [["1042", ORDER], ["1043", 18], ["1044", 9]]), title="A row for each order", note="40M rows. No longer by product."),
    column(records(["day", "€"], [["2 Nov", "1.0M"], ["3 Nov", "1.1M"], ["4 Nov", "1.1M"]]), title="A row for each day", note="1,000 rows. By day, and by nothing else."),
)
