"""What a site can answer to one GET, and what the crawler does then."""

from visuals import column, records, still

still(
    "Six answers to `GET /roses`. Only one row makes the whole site wait.",
    column(
        records(
            ["Answer", "It means", "We"],
            [
                ["200", "found", "store it"],
                ["304", "no change", "keep our copy"],
                ["301", "it moved", "follow it"],
                ["404", "not there", "drop it"],
                ["429, 503", "too busy", "rest the site"],
                ["nothing", "a failure", "try later"],
            ],
            now=4,
        )
    ),
)
