"""Minimum Interval to Include Each Query: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[1, 9], [3, 5], [4, 4], [12, 15]], [4, 5, 8, 10, 13]],
    [[[2, 6]], [1, 2, 6, 7]],
    [[[5, 10], [5, 7], [8, 10]], [9, 6, 5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[1, 1]], [1]],
    [[[1, 10**7]], [10**7, 1]],
    [[[10**7, 10**7]], [1]],
    # Repeated queries and repeated intervals.
    [[[3, 7], [3, 7], [1, 20]], [5, 5, 15, 5, 15]],
]


def valid(intervals, queries) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(intervals) <= 10**5
        and 1 <= len(queries) <= 10**5
        and all(len(i) == 2 and 1 <= i[0] <= i[1] <= 10**7 for i in intervals)
        and all(1 <= q <= 10**7 for q in queries)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def interval(low, high, widest):
        left = rng.randint(low, high)
        return [left, min(high, left + rng.randint(0, widest))]

    yield [
        [interval(1, 99_999, 5_000) for _ in range(4_000)],
        [rng.randint(1, 99_999) for _ in range(4_000)],
    ]
    # Nested around the same middle, so almost every interval stays open for every query.
    nested = [[50_000 - d, 50_000 + d] for d in range(1, 4_001)]
    rng.shuffle(nested)
    yield [nested, [rng.randint(45_000, 55_000) for _ in range(4_000)]]
    yield [
        [interval(1, 10**7, 10**4) for _ in range(3_000)],
        [rng.randint(1, 10**7) for _ in range(3_000)],
    ]
