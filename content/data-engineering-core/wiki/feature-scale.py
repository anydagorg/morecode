"""A year for training, and one row for each customer for the shop."""

from visuals import bars, column, still

CUSTOMERS, DAYS, FEATURES = 2_000_000, 365, 20
offline = CUSTOMERS * DAYS
BASKETS = 60_000  # a day, opened by a customer who is signed in: half of the 120,000
examples = BASKETS * DAYS
assert (offline, examples) == (730_000_000, 21_900_000)
assert round(offline * (3 + FEATURES) * 8 / 1e9) == 134  # GB: customer, two times and the features
assert CUSTOMERS * (2 + FEATURES) * 8 == 352_000_000  # bytes online
assert round(BASKETS / 86_400, 1) == 0.7  # reads a second on average

still(
    "Assumed: a year is kept, and 60,000 of the 120,000 baskets a day are opened by a customer who is signed in.",
    column(
        bars(
            ("Offline: one per customer and day", offline, "730 million", "table"),
            ("Examples to learn from: baskets", examples, "21.9 million", "file"),
            ("Online: one per customer", CUSTOMERS, "2 million", "cache", "now"),
        )
    ),
)
