"""What comes in, what we make from it, and what goes out, in terabytes a day."""

from visuals import bars, column, still

uploads, views = 10_000, 10_000_000
original, made, view = 1.2, 0.6, 0.1  # GB
came, copies, went = uploads * original / 1000, uploads * made / 1000, views * view / 1000
assert (came, copies, went) == (12, 6, 1000)
assert 80 < went / came < 84
assert round(300 * 2.5 / 8) == 94  # MB in five minutes of 720p: about 100
assert round(went * 8_000 / 86_400) == 93  # gigabits a second

still(
    "10,000 uploads of 1.2 GB and 10M views of 100 MB a day.",
    column(
        bars(
            ("Uploaded", came, "12 TB a day", "file"),
            ("Made in three sizes", copies, "6 TB a day", "server"),
            ("Watched", went, "1,000 TB a day", "phone", "now"),
        )
    ),
)
