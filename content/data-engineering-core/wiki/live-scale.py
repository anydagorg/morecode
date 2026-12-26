"""A busy hour: few orders come in, and many screens ask for them."""

from visuals import bars, column, still

SCREENS, EVERY = 300, 5
asked = SCREENS * 3_600 // EVERY
ORDERS, COUNTRIES = 50 * 60, 10
assert (asked, asked // 3_600, ORDERS, 60 * COUNTRIES) == (216_000, 60, 3_000, 600)
DAY = 24 * 60 * COUNTRIES
assert (DAY, 3 * DAY) == (14_400, 43_200)
KEPT = 3 * 44_000  # orders that the job remembers, at 100 bytes each
assert (KEPT, KEPT * 100 / 1e6) == (132_000, 13.2)
assert asked // ORDERS == 72

still(
    "A busy hour, with assumed numbers. For each order that comes in, the screens ask 72 times.",
    column(
        bars(
            ("Questions from 300 screens, every 5 seconds", asked, "216,000", "browser", "now"),
            ("Orders placed", ORDERS, "3,000", "database"),
            ("Rows for 60 minutes and 10 countries", 60 * COUNTRIES, "600", "table"),
        )
    ),
)
