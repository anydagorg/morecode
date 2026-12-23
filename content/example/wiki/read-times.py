"""What a read costs, and which key a full cache drops: bars and records, side by side."""

from visuals import bars, column, records, still

still(
    "A cache is fast because it is small, so it has to choose what to keep.",
    column(
        bars(("Database", 50, "50 ms", "database"), ("Cache", 1, "1 ms", "cache", "now")),
        title="One read",
        note="The same row, **50 times** faster.",
    ),
    column(
        records(
            ["key", "last read"],
            [["feed", "2 min"], ["cart", "30 min"]],
            focus="last read",
            bad=1,
            notes={1: "dropped"},
        ),
        title="A full cache",
    ),
)
