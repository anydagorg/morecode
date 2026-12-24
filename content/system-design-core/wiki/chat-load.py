"""Connections that are open at the peak, against those that send something in one second."""

from visuals import bars, column, still

DAY = 86_400
people, each = 30_000_000, 40
messages = people * each
average = messages / DAY
peak = 3 * average
connections = 10_000_000
assert messages == 1_200_000_000
assert round(average, -3) == 14_000 and round(peak, -3) == 42_000
assert round(connections / 42_000) == 238

still(
    "Our assumption: 30M people send 40 messages each a day. This is the peak.",
    column(
        bars(
            ("Open connections", connections, "10,000,000", "phone", "now"),
            ("Sending in one second", peak, "42,000", "file"),
        )
    ),
)
