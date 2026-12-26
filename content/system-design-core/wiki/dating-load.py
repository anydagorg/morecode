"""Stacks opened, swipes and matches, a second."""

from visuals import bars, column, still

DAY = 86_400
people, swipes_each, opens_each, peak = 10_000_000, 60, 3, 3
swipes = people * swipes_each
assert swipes == 600_000_000
swipes_s = swipes / DAY * peak
stacks_s = people * opens_each / DAY * peak
matches_s = swipes_s / 100
assert round(swipes / DAY, -3) == 7_000
assert round(swipes_s, -3) == 21_000
assert round(stacks_s, -3) == 1_000
assert round(matches_s, -1) == 210

still(
    "10M people a day, 60 swipes each, at the evening peak. 1 in 100 is a match.",
    column(
        bars(
            ("Stacks opened", stacks_s, "1,000 a second", "phone"),
            ("Swipes", swipes_s, "21,000 a second", "database", "now"),
            ("Matches", matches_s, "210 a second", "person"),
        )
    ),
)
