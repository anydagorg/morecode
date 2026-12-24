"""The work behind one place: counting rows against walking a sorted set."""

from visuals import bars, column, still

ahead, steps = 3_600_000, 50
assert ahead // steps == 72_000

still(
    "One question: what is Kofi's place? The bars are to scale.",
    column(
        bars(
            ("Database", ahead, "3.6M entries", "database", "bad"),
            ("Sorted set", steps, "about 50 steps", "cache", "now"),
        )
    ),
)
