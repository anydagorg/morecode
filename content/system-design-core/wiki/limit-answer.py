"""What a refused client is told, and which part of it is a standard."""

from visuals import column, records, still

still(
    "What a refused answer carries. Only the first two are standards today.",
    column(
        records(
            ["Sent", "Says", "Status"],
            [
                ["429", "too many", "standard"],
                ["Retry-After", "wait 1 s", "standard"],
                ["RateLimit", "0 left", "draft"],
                ["X-RateLimit-*", "0 left", "custom"],
            ],
            done=[0, 1],
        )
    ),
)
