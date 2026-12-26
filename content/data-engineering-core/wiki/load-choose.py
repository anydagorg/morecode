"""Four of Quillby's tables, what changes in each of them, and how to load it."""

from visuals import column, records, still

still(
    "What changes in a table says how to load it. Small ones like `products` are written whole.",
    column(
        records(
            ["table", "changes", "load"],
            [
                ["parcel_scans", "new rows", "append"],
                ["daily_revenue", "whole days", "replace"],
                ["orders", "new, old", "merge"],
                ["products", "a few rows", "replace"],
            ],
        )
    ),
)
