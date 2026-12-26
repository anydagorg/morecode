"""What the shop served on Tuesday beside what the definition gives: one feature is wrong everywhere."""

from visuals import column, records, still

ORDERS, GOODS, DELIVERY = 3, 75, 6
right, served = GOODS / ORDERS, (GOODS + ORDERS * DELIVERY) / ORDERS
assert (right, served) == (25, 31)

still(
    "A new page works out the average itself, and counts the €6 for delivery too. No run failed. Assumed shares.",
    column(
        records(["feature", "served", "again", "differ"], [["orders", ORDERS, ORDERS, "0.1%"], ["average", f"€{served:.0f}", f"€{right:.0f}", "97%"], ["clicks", 3, 3, "2%"]], now=1, focus="differ"),
        title="Iris's values, and how many baskets differ",
    ),
)
