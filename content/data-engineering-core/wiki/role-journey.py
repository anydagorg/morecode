"""Order 1042 on its way from the shop's database to a chart someone reads."""

from visuals import bars, column, records, still

LINES = [("pen", 30), ("ink", 8), ("pad", 12)]
ORDER, SALES_A_DAY, EACH = sum(money for _, money in LINES), 100_000, 10  # € a sale on average
assert (ORDER, SALES_A_DAY * EACH) == (50, 1_000_000)

still(
    "Order 1042 on its way: one order in the shop on Monday, three rows in the warehouse, a part of a bar on a chart.",
    column(
        records(["order", "customer"], [["1042", "Ana"]], now=0),
        title="Monday: the shop's database",
        note="On 2 November Ana buys 2 pens, 1 ink and 4 pads.",
    ),
    column(
        records(["order", "item", "€"], [["1042", name, money] for name, money in LINES], now=[0, 1, 2]),
        title="Tuesday night: the warehouse",
        note="A pipeline copies it over and keeps one row for each product: €50.",
    ),
    column(
        bars(("Sat 31 Oct", 0.9, "€0.9M"), ("Sun 1 Nov", 0.8, "€0.8M"), ("Mon 2 Nov", 1.0, "€1.0M", None, "now")),
        title="Tuesday 08:00: a chart",
        note="The manager sees Monday's sales. Ana's €50 are in them.",
    ),
)
