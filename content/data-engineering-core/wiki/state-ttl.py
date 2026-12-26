"""Counts with a time to live of 24 hours: each runs from the customer's last view."""

from visuals import column, records, still

HOUR = {"Mon 09:00": 9, "Mon 11:00": 11, "Tue 08:00": 24 + 8}
LIVES, NOW = 24, 24 + 12  # Tuesday 12:00
assert HOUR["Mon 09:00"] + LIVES <= NOW and HOUR["Mon 11:00"] + LIVES <= NOW < HOUR["Tue 08:00"] + LIVES

still(
    "Each count lives 24 hours from the customer's **last view**. Here it is Tuesday, 12:00.",
    column(
        records(
            ["customer", "last view", "count"],
            [["Ana", "Mon 09:00", "expired"], ["Mia", "Mon 11:00", "expired"], ["Ben", "Tue 08:00", "3"]],
            bad=[0, 1],
        )
    ),
)
