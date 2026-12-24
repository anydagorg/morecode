"""New links against clicks, a second."""

from visuals import bars, column, still

DAY = 86_400
links, clicks = 1_000_000, 1_000_000_000
new, average = links / DAY, clicks / DAY
peak = 10 * average
assert round(new) == 12
assert round(average, -3) == 12_000
assert round(peak, -4) == 120_000

still(
    "1M new links and 1B clicks a day. The peak is ten times the average.",
    column(
        bars(
            ("New links", new, "12 a second", "file"),
            ("Clicks", average, "12,000 a second", "phone"),
            ("At the peak", peak, "120,000 a second", "phone", "now"),
        )
    ),
)
