"""The same two features, read twice: for thousands of old baskets, and for one customer now."""

from datetime import date

from visuals import column, records, still

assert date(2026, 12, 8).weekday() == 1
OLD = [("12 Oct", 0, 2, "no"), ("3 Nov", 5, 6, "yes"), ("21 Nov", 1, 1, "no"), ("5 Dec", 2, 4, "yes")]

still(
    "Tuesday 8 December 2026, 14:20. Iris opens her basket. Will she order today, or would free delivery help?",
    column(records(["basket", "orders", "clicks", "ordered"], OLD, focus="ordered"), title="To learn from: old baskets"),
    column(records(["now", "Iris"], [["orders, 90 days", 3], ["clicks, 10 minutes", 3], ["read in", "5 ms"], ["chance to order", "40%"]], now=3), title="To answer: one customer"),
)
