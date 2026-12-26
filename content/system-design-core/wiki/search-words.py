"""Four words, from very common to very rare, and how far back its newest list goes."""

from visuals import column, records, still

POSTS, CAP, DAY = 5_000, 10_000, 86_400


def lasts(one_in):
    """How many seconds of posts fill a list."""
    return CAP / (POSTS / one_in)


assert lasts(25) == 50
assert round(lasts(100_000) / DAY, 1) == 2.3
assert round(POSTS * DAY * 365 * 5 / 1e9) == 788  # all the posts with `noctilucent` in 5 years

# The sizes the page gives: 100 bytes for an entry in memory, 16 in a file, 10 words in a post.
assert 1_000_000 * 2 * CAP * 100 == 2 * 10**12  # 2 TB
assert round(POSTS * DAY * 365 * 5 * 10 * 16 / 1e12) == 126  # TB
assert round(POSTS * DAY * 10 * 100 / 1e12, 1) == 0.4  # TB a day
assert round(788 * 16 / 1000) == 13  # KB

still(
    "The newest list stops at 10,000 posts. For `today`, that is only 50 seconds.",
    column(
        records(
            ["Word", "1 post in", "Newest"],
            [
                ["the", "2", "none"],
                ["today", "25", "50 seconds"],
                ["meteor", "100,000", "2.3 days"],
                ["noctilucent", "1 billion", "in a file"],
            ],
            now=2,
        )
    ),
)
