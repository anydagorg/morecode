"""Hot, cool and archived: what each class of Amazon S3 asks, and what a year of raw clicks costs there."""

from visuals import bars, column, records, still

CLICKS = 1.6  # TB of JSON a year
HOT, COOL, ARCHIVE = 20, 12, 1  # € a TB a month, assumed
assert (round(CLICKS * HOT, 2), round(CLICKS * COOL, 2), round(CLICKS * ARCHIVE, 2)) == (32, 19.2, 1.6)

still(
    "Colder classes cost less to keep and more to read, and have a shortest time that you pay for.",
    column(
        records(
            ["S3 class", "at least", "read in"],
            [
                ["Standard", "—", "ms"],
                ["Standard-IA", "30 days", "ms"],
                ["Flexible", "90 days", "min–hours"],
                ["Deep Archive", "180 days", "hours"],
            ],
            focus="read in",
        ),
        title="What a class asks",
        note="“At least”: the days you pay for.",
    ),
    column(
        bars(
            ("Hot: Standard", CLICKS * HOT, "€32", "database"),
            ("Cool: Standard-IA", CLICKS * COOL, "€19.20", "database"),
            ("Archive: Deep Archive", CLICKS * ARCHIVE, "€1.60", "database", "done"),
        ),
        title="A year of raw clicks, per month",
        note="1.6 TB at an assumed €20, €12, €1 a TB.",
    ),
)
