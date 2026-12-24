"""The disk that the old counts of each window need, by the size of their boxes."""

from visuals import bars, column, still

BYTES = 16  # 8 for the video and 8 for its count, in a sorted file
# Different videos seen in a minute, an hour and a day: assumptions.
minute, hour, day = (seen * BYTES / 1e9 for seen in (2e6, 40e6, 300e6))
assert (minute, hour, day) == (0.032, 0.64, 4.8)
in_minutes = 30 * 24 * 60 * minute
assert 30 * 24 * 60 == 43_200 and round(in_minutes) == 1_382
hours, days, minutes = 24 * hour, 30 * day, 60 * minute
assert (round(minutes, 1), round(hours), round(days)) == (1.9, 15, 144)
assert 60 + 24 + 30 == 114 and round(minutes + hours + days) == 161 and round(161 / 20) == 8
assert round(24 * 60 * minute) == 46  # a day in minutes

still(
    "What the old counts take on disk. A bigger box holds each video once.",
    column(
        bars(
            ("Month: 43,200 minutes", in_minutes, "1,400 GB", "file"),
            ("Month: 30 days", days, "144 GB", "file", "now"),
            ("Day: 24 hours", hours, "15 GB", "file", "now"),
            ("Hour: 60 minutes", minutes, "2 GB", "file", "now"),
        )
    ),
)
