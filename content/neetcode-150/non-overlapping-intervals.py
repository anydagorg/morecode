"""Non-overlapping Intervals: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[1, 10], [2, 3], [4, 5], [6, 7]]],
    [[[5, 9], [1, 5], [9, 12]]],
    [[[0, 2], [0, 2], [1, 3], [1, 3]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0, 1]]],
    [[[-50000, 50000]]],
    [[[-50000, 50000], [-50000, -49999], [49999, 50000]]],
    # The one that starts first is the one to delete.
    [[[1, 100], [11, 22], [1, 11], [2, 12]]],
]


def valid(intervals) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(intervals) <= 10**5 and all(
        len(i) == 2 and -50000 <= i[0] < i[1] <= 50000 for i in intervals
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 6000
    # Back to back and shuffled: nothing to delete.
    chain = [[i * 16 - 48000, i * 16 - 47984] for i in range(n)]
    rng.shuffle(chain)
    yield [chain]
    # All nested around the middle: only one can stay.
    nested = [[-i - 1, i + 1] for i in range(n)]
    rng.shuffle(nested)
    yield [nested]
    # Short ones with a few long ones over them.
    mixed = []
    for _ in range(n):
        length = rng.randint(1, 40) if rng.random() < 0.95 else rng.randint(1000, 50000)
        start = rng.randint(-50000, 50000 - length)
        mixed.append([start, start + length])
    yield [mixed]
