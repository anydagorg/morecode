"""What happens each second, and what the likes would do to the index."""

from visuals import bars, column, still

DAY, YEARS = 86_400, 5
posts, likes, searches, words = 5_000, 50_000, 10_000, 10
assert posts * DAY == 432_000_000
assert likes // posts == 10  # an average post
assert likes * DAY == 4_320_000_000
assert round(posts * DAY * 365 * YEARS / 1e9) == 788
assert posts * words == 50_000

# A post moves at 8 likes and each time they double. Of 100 posts, 1 gets 640 likes, 9 get 30, 90 get 1.
GROUPS = [(1, 640), (9, 30), (90, 1)]
moves = sum(n * sum(8 * 2**k <= got for k in range(20)) for n, got in GROUPS)
assert sum(n * got for n, got in GROUPS) == 1_000 and moves == 25
changes = likes * words * moves // 1_000
assert changes == 12_500
assert round((posts * words + changes) / 40, -2) == 1_600  # for each of 40 servers

still(
    "Each second, on average. A post is in 10 lists, so one like would change all 10.",
    column(
        bars(
            ("New posts", posts, "5,000", "file"),
            ("Searches", searches, "10,000", "browser"),
            ("Likes", likes, "50,000", "person"),
            ("Likes × 10 lists", likes * words, "500,000", "table", "bad"),
        )
    ),
)
