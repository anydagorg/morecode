"""Clicks a second, against the new rows of counts that they become."""

from visuals import bars, column, still

DAY = 86_400
average, ads = 3_000, 20_000
peak = 5 * average
clicks = average * DAY
assert clicks == 259_200_000  # "260 million a day"
assert clicks / ads == 12_960  # an ad's day, on average
assert clicks / ads / 1_440 == 9  # its minute
rows = ads * 1_440
assert rows == 28_800_000 and clicks / rows == 9
assert round(ads / 60) == 333
assert round(clicks * 200 / 10**9) == 52  # GB a day, at 200 bytes a click
assert round(clicks * 200 * 7 / 10**9) == 363
assert round(clicks * 200 * 365 / 10**12) == 19

still(
    "260M clicks a day on 20,000 ads. The peak is five times the average.",
    column(
        bars(
            ("Clicks", average, "3,000 a second", "phone"),
            ("Clicks at the peak", peak, "15,000 a second", "phone", "now"),
            ("New counts, at most", ads / 60, "333 a second", "table"),
        )
    ),
)
