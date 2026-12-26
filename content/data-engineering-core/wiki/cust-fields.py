"""Where each field comes from, what happens to its old value, and what a version for every change would cost."""

from visuals import bars, column, records, still

BOUGHT = 40_000 + 30_000  # orders on the web, and receipts with a card, in a day
CUSTOMERS = 2_900_000
each = BOUGHT * 2 * 365  # a purchase changes "last 90 days" when it comes and when it drops out
monthly = CUSTOMERS * 12
moved = CUSTOMERS * 5 // 100
assert (each, monthly, moved) == (51_100_000, 34_800_000, 145_000)

still(
    "Assumed: 70,000 purchases a day by known customers, and 5 in 100 customers move in a year.",
    column(
        records(["field", "from", "old value"], [["name", "web shop", "overwritten"], ["address", "newest", "a version"], ["90 days", "purchases", "monthly"], ["newsletter", "consents", "all kept"]], focus="old value"),
        title="A rule for each field",
    ),
    column(
        bars(("“90 days”, a version each time", each, "51.1 million", "table", "bad"), ("“90 days”, once a month", monthly, "34.8 million", "table"), ("Address, a version each time", moved, "145,000", "table", "done")),
        title="Rows in a year",
    ),
)
