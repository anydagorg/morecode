"""How many rows a chart of one ad's year reads."""

from visuals import bars, column, still

raw = 12_960 * 365
minutes, hours, days = 1_440 * 365, 24 * 365, 365
assert (minutes, hours) == (525_600, 8_760)
assert round(raw / 10**6, 1) == 4.7

still(
    "Rows to read for one ad's chart of a year.",
    column(
        bars(
            ("From the raw clicks", raw, "4.7 million", "file"),
            ("From counts by minute", minutes, "525,600", "table"),
            ("From counts by hour", hours, "8,760", "table"),
            ("From counts by day", days, "365", "table", "now"),
        )
    ),
)
