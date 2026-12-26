"""Three ages of the same number, and the machine hours that each takes in a day."""

from visuals import bars, column, still

NIGHT = 10 * 12 / 60  # ten machines for the 12 minutes until daily_revenue is there
LOADS = 288 * 1 / 60  # a load every 5 minutes, one machine for one minute
STREAM = 2 * 24  # two machines that always run
assert (NIGHT, LOADS, STREAM, STREAM / LOADS) == (2, 4.8, 48, 10)
HOUR = 0.30  # what the nightly run's €2 comes to: ten machines for 40 minutes
assert round(HOUR * 10 * 40 / 60, 2) == 2.00
euros = [round(h * HOUR, 2) for h in (NIGHT, LOADS, STREAM)]
assert euros == [0.6, 1.44, 14.4]

still(
    "Machine hours a day. Assumed: 10 machines at night, 1 for a minute per load, 2 for the stream, €0.30 an hour.",
    column(
        bars(
            ("Once a night: a day old", NIGHT, "2.0 h, €0.60", "clock"),
            ("Every 5 minutes: 10 minutes old", LOADS, "4.8 h, €1.44", "file"),
            ("All the time: 10 seconds old", STREAM, "48 h, €14.40", "server", "now"),
        )
    ),
)
