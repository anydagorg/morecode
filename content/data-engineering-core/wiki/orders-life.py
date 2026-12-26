"""Order 9004 in the two tables that people read: as it is now, and as it was at every moment."""

from datetime import date

from visuals import column, records, still

assert (date(2026, 11, 23).weekday(), date(2026, 11, 25).weekday()) == (0, 2)
CHANGES = [("Mon 10:02", "placed", 40), ("Mon 10:09", "placed", 25), ("Mon 15:10", "shipped", 25), ("Wed 11:30", "delivered", 25)]
_, status, total = CHANGES[-1]
assert (status, total, len(CHANGES)) == ("delivered", 25, 4)

still(
    "Order 9004. A notebook for €15 is taken out after 7 minutes. Only the history still knows about the €40.",
    column(records(["order", "status", "total"], [["9004", status, f"€{total}"]], done=0), title="As it is now", note="One row for each order."),
    column(
        records(["from", "status", "total"], [[when, state, f"€{euros}"] for when, state, euros in CHANGES], now=0),
        title="Its history", note="One row for each state it was in.",
    ),
)
