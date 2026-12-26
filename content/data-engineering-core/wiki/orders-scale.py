"""How many rows the first copy has, and how few change after it."""

from visuals import bars, column, still

ORDERS, PLACED, SHIPPED, DELIVERED = 40_000_000, 40_000, 40_000, 40_000
changes = PLACED + SHIPPED + DELIVERED
loads = 24 * 60 // 5
assert (changes, loads, round(changes / loads), round(changes / 86_400, 1)) == (120_000, 288, 417, 1.4)
EVENT, ROW, DAYS = 1_000, 250, 1_000  # bytes: an event with its envelope is an assumption
assert changes * EVENT == 120e6
KEPT = ORDERS + changes * DAYS
assert (KEPT, KEPT * EVENT, KEPT * ROW) == (160_000_000, 160e9, 40e9)
SPEED = 10_000  # rows copied in a second, an assumption
assert (ORDERS / SPEED, round(ORDERS / SPEED / 60)) == (4_000, 67)
assert round(2 * ORDERS / SPEED / 3_600, 1) == 2.2  # GB of log written meanwhile, at 2 GB an hour

still(
    "The first copy is as much as 333 days of changes. All numbers are assumptions.",
    column(
        bars(
            ("Orders in the first copy, once", ORDERS, "40,000,000", "database"),
            ("Changes in a day", changes, "120,000", "file", "now"),
            ("Changes in one load, every 5 minutes", changes / loads, "about 417", "file"),
        )
    ),
)
assert round(ORDERS / changes) == 333
