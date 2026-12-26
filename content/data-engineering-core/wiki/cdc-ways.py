"""What a query, triggers and the log find of the changes in a table, and what each costs."""

from visuals import column, records, still

still(
    "Three ways to find the changes in a table. The query is one on `updated_at`. Every change means deletes too.",
    column(
        records(
            ["Way", "Finds", "Costs"],
            [["Query", "last version", "one query"], ["Triggers", "every change", "each write"], ["Log", "every change", "upkeep"]],
            now=2,
        )
    ),
)
