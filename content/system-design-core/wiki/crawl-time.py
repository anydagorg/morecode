"""How long the crawl takes: with more machines, and for one very big site."""

from visuals import bars, column, still

DAY, PAGES = 86_400, 6_000_000_000
OPEN, FETCH, PAUSE = 1_000, 2, 5  # open requests on a machine and seconds: assumptions
rate = OPEN // FETCH
assert rate == 500


def days(machines):
    return PAGES / (machines * rate) / DAY


big = 1_000_000 * PAUSE / DAY
assert round(days(10), 1) == 13.9 and round(days(15), 1) == 9.3 and round(big) == 58
assert round(days(1)) == 139
most = 200_000
assert round(most * PAUSE / DAY, 1) == 11.6

still(
    "The deadline is day 14. More machines help the crawl, but not the big site.",
    column(
        bars(
            ("10 machines", days(10), "13.9 days", "server"),
            ("15 machines", days(15), "9.3 days", "server", "now"),
            ("A site of 1M pages", big, "58 days", "browser", "bad"),
        )
    ),
)
