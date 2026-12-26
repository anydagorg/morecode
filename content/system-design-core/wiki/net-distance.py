"""A round trip across the ocean, the least it can take, and one to a machine nearby."""

from visuals import bars, column, still

KM, KM_PER_SECOND = 5_600, 200_000
floor = round(2 * KM / KM_PER_SECOND * 1000)
assert floor == 56
assert 2500 / 80 == 31.25  # the longest bar takes 2.5 seconds

still(
    "One question and its answer. Played about 30 times slower than real life.",
    column(
        bars(
            ("New York to London and back", 80, "over 80 ms", "cdn"),
            ("The same trip at the speed of light in fiber", floor, f"{floor} ms", "clock"),
            ("A server nearby", 1, "under 1 ms", "server", "now"),
        )
    ),
)
