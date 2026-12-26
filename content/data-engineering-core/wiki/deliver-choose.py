"""Four jobs on Quillby's events, what a repeat or a loss would do to each, and what to choose."""

from visuals import column, records, still

still(
    "Ask what a lost event and a repeated one would cost. Then choose.",
    column(
        records(
            ["job", "if twice", "choose"],
            [
                ["live views", "too high", "either"],
                ["packing list", "2 parcels", "key"],
                ["day's total", "too high", "together"],
                ["order email", "2 emails", "record"],
            ],
        )
    ),
)
