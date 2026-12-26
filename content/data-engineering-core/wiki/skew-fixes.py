"""Which fix to try first for which cause."""

from visuals import column, records, still

still(
    "For a skewed join: find the heavy key, then take the cheapest fix that fits.",
    column(
        records(
            ["the cause", "try first"],
            [
                ["NULLs, inner join", "nothing to do"],
                ["NULLs, left join", "set them aside"],
                ["a default as -1", "keys apart"],
                ["Spark can cut it", "let it"],
                ["few on other side", "keys apart"],
                ["anything else", "salt"],
            ],
        ),
    ),
)
