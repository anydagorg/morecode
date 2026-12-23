"""How long one read takes from the database, from a cache and from the server's own memory."""

from visuals import bars, column, still

still(
    "One read of the same row. Played 50 times slower than real life.",
    column(
        bars(
            ("Postgres", 50, "50 ms", "database"),
            ("Redis", 1, "1 ms", "cache", "now"),
            ("In the server's own memory", 0, "nanoseconds", "server"),
        )
    ),
)
