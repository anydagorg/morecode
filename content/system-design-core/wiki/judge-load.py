"""How many submissions a second arrive on a quiet day, in the contest, and in its last ten minutes."""

from visuals import bars, column, still

quiet = 90_000 / 86_400
people, each = 24_000, 10
total = people * each
contest = total / (2 * 3600)
rush = total / 4 / 600
assert total == 240_000
assert round(quiet) == 1 and round(contest) == 33 and rush == 100

still(
    "Submissions a second. The Harbour Cup runs from 18:00 to 20:00.",
    column(
        bars(
            ("A quiet day", quiet, "1", "person"),
            ("The contest", contest, "33", "person"),
            ("Its last 10 minutes", rush, "100", "person", "now"),
        )
    ),
)
