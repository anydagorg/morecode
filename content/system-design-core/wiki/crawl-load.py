"""Six billion pages in two weeks: pages and links, a second."""

from visuals import bars, column, still

PAGES, DAYS, LINKS, SIZE = 6_000_000_000, 14, 50, 100_000  # links on a page and bytes of a page are assumptions
a_second = PAGES / (DAYS * 86_400)
assert round(a_second, -3) == 5_000
found = 5_000 * LINKS
assert found == 250_000
assert PAGES * SIZE == 600e12 and 5_000 * SIZE == 500e6  # 600 TB in all, 500 MB a second

still(
    "6B pages in 14 days, with about 50 links on each. Most links are known already.",
    column(
        bars(
            ("Pages to fetch", 5_000, "5,000 a second", "browser"),
            ("Links to check", found, "250,000 a second", "queue", "now"),
        )
    ),
)
