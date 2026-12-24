"""The four things to store, how long each one matters, and where that puts it."""

from visuals import column, records, still

still(
    "The sooner a thing is out of date, the less it matters to lose it.",
    column(
        records(
            ["What", "Matters for", "Kept in"],
            [
                ["Position", "4 seconds", "memory"],
                ["Offer", "10 seconds", "memory"],
                ["Quote", "5 minutes", "database"],
                ["Ride", "years", "database"],
            ],
            focus="Matters for", now=[0, 1],
        )
    ),
)
