"""The people who come at 10:00 against the seats there are."""

from visuals import bars, column, still

people, seats, each = 80_000, 4_000, 2
buyers = seats // each
assert people // seats == 20
assert buyers == 2_000 and people // buyers == 40

still(
    "A big sale opens at 10:00. With 2 seats for each buyer, 1 person in 40 buys.",
    column(
        bars(
            ("People", people, "80,000", "person", "now"),
            ("Seats", seats, "4,000", "table"),
            ("Buyers", buyers, "2,000", "key"),
        )
    ),
)
