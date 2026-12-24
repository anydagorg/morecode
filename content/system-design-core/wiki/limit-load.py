"""How many checks a second there are, against what one store node can do."""

from visuals import bars, column, still

DAY = 86_400
requests = 3_000_000_000
average = requests / DAY
peak = 3 * average
node = 50_000  # an assumption, to be measured
assert round(average, -3) == 35_000
assert round(peak, -4) == 100_000
assert 1_000_000 * 200 == 200 * 10**6  # a million buckets of 200 bytes

still(
    "Checks a second, for 3B requests a day. The peak is three times the average.",
    column(
        bars(
            ("On average", average, "35,000", "phone"),
            ("At the peak", peak, "100,000", "phone", "now"),
            ("One store node", node, "50,000", "cache"),
        )
    ),
)
