"""Which join to expect, by size and by join type."""

from visuals import column, records, still

still(
    "Which join Spark uses depends on the sizes, and on whether the join keeps rows that find no match.",
    column(
        records(
            ["the tables", "Spark does"],
            [
                ["one under 10 MB", "broadcast"],
                ["both large", "sort-merge"],
                ["small, over 10 MB", "hint broadcast"],
                ["bucketed alike", "no shuffle"],
            ],
        ),
        title="By size",
    ),
    column(
        records(
            ["join", "may be copied"],
            [["inner", "either side"], ["left outer", "the right one"], ["right outer", "the left one"], ["full outer", "neither"]],
        ),
        title="By join type",
        note="The side whose unmatched rows must be kept is never the copy.",
    ),
)
