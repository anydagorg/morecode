"""One click, three ways of working on it: how long it waits and what the machines run for."""

from visuals import column, records, still

NIGHTLY, ALWAYS = 10 * 1, 2 * 24  # machine hours a day: 10 machines for an hour, or 2 all day
assert (NIGHTLY, ALWAYS) == (10, 48)

still(
    "A click of 12:00:03, three ways, and the machine hours a day for each, which are assumptions.",
    column(
        records(
            ["way", "shows up", "hours/day"],
            [["nightly", "next 03:00", str(NIGHTLY)], ["micro-batch", "12:00:11", str(ALWAYS)], ["each event", "12:00:03", str(ALWAYS)]],
        )
    ),
)
