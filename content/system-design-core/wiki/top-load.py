"""Views a second, against the times someone asks for a list."""

from visuals import bars, column, still

DAY, COUNTERS = 86_400, 20
average, asked = 100_000, 20_000
peak = 3 * average
assert average * DAY == 8_640_000_000  # "8.6 billion a day"
assert (average / COUNTERS, peak / COUNTERS) == (5_000, 15_000)

# Different videos seen in a window, an assumption, and 40 bytes for each in a table in memory.
SEEN = {"hour": 40e6, "day": 300e6, "month": 1e9, "ever": 2e9}
assert average * 3_600 / SEEN["hour"] == 9  # views of an average video in an hour
memory = {name: seen * 40 / 1e9 for name, seen in SEEN.items()}
assert memory == {"hour": 1.6, "day": 12, "month": 40, "ever": 80}
assert round(sum(memory.values()), 1) == 133.6 and round(sum(memory.values()) / COUNTERS, 1) == 6.7
assert 4 * 100 * 100 == 40_000  # four lists of 100 videos, at 100 bytes each

still(
    "How many a second. 8.6B views a day, and a peak of three times the average.",
    column(
        bars(
            ("Views", average, "100,000", "phone"),
            ("Views at the peak", peak, "300,000", "phone", "now"),
            ("Lists asked for", asked, "20,000", "browser"),
        )
    ),
)
