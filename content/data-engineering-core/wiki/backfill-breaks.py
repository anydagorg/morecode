"""Four things that make a second run differ from the first, and what to use instead."""

from visuals import column, records, still

still(
    "Four things that make the second run of a job give something else, and what to do instead.",
    column(
        records(
            ["it uses", "twice gives", "instead"],
            [
                ["now()", "another day", "a given day"],
                ["append", "two rows", "replace"],
                ["random id", "two ids", "fixed id"],
                ["an email", "two emails", "a record"],
            ],
        )
    ),
)
