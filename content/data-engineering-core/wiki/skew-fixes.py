"""Which fix to try first for which cause."""

from visuals import column, records, still

still(
    "Find the key that is heavy, then pick the cheapest fix that fits its cause.",
    column(
        records(
            ["the cause", "try first"],
            [
                ["NULLs, inner join", "nothing to do"],
                ["NULLs, left join", "set them aside"],
                ["a default as -1", "set aside too"],
                ["Spark can cut it", "let it"],
                ["few rows match", "keys apart"],
                ["anything else", "salt"],
            ],
        ),
    ),
)
