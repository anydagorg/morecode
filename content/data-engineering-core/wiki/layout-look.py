"""What to look at in a slow job, and what it points to."""

from visuals import column, records, still

still(
    "Start with the slowest stage in Spark's web page, and compare what you see with what the query needs.",
    column(
        records(
            ["you see", "try"],
            [
                ["one long task", "the skew fixes"],
                ["too much read", "format, folders"],
                ["tiny files", "compaction"],
                ["a large shuffle", "filter, broadcast"],
                ["spill", "more partitions"],
            ],
        ),
    ),
)
