"""Four of Quillby's sources, and the way each one is read."""

from visuals import column, records, still

still(
    "Four of Quillby's sources, each read in the way that fits it.",
    column(
        records(
            ["Source", "What it is", "Read by"],
            [
                ["products", "5,000 rows", "full copy"],
                ["orders", "40M rows", "updated_at"],
                ["payments", "an API", "new pages"],
                ["carts", "big, deletes", "the log"],
            ],
            focus="Read by",
        )
    ),
)
