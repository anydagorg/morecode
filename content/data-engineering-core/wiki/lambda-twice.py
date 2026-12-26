"""A new rule, to leave out the staff's own clicks, went into the batch code only."""

from visuals import column, records, still

STREAM, BATCH = 960, 910  # how often the pen went into a basket on Monday, with and without the staff's 50
assert STREAM - BATCH == 50

still(
    "Staff were left out in one code only. At 03:00 Monday's number **falls by 50**.",
    column(
        records(
            ["layer", "Monday", "staff"],
            [["speed", f"{STREAM:,}", "counted"], ["batch", f"{BATCH:,}", "left out"]],
            now=0,
        )
    ),
)
