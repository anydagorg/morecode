"""How long a service may be down in a year with two, three and four nines."""

from visuals import bars, column, still

YEAR = 365.25 * 24
down = [YEAR * share for share in (0.01, 0.001, 0.0001)]
assert round(down[0] / 24, 2) == 3.65
assert int(down[1] * 100) / 100 == 8.76
assert round(down[2] * 60, 1) == 52.6

still(
    "Time a service may be down in a year. Each extra nine leaves a tenth of it.",
    column(
        bars(
            ("99% up", down[0], "3.65 days", "clock"),
            ("99.9% up", down[1], "8.76 hours", "clock", "now"),
            ("99.99% up", down[2], "52.6 minutes", "clock"),
        )
    ),
)
