"""Merge Triplets to Form Target Triplet: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[3, 1, 2], [1, 6, 2], [2, 2, 4], [9, 1, 1]], [3, 6, 4]],
    [[[4, 2, 1], [1, 5, 3]], [4, 4, 3]],
    [[[7, 7, 7]], [7, 7, 7]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[1, 1, 1]], [1, 1, 1]],
    [[[1000, 1000, 1000]], [1, 1, 1]],
    [[[1, 1, 1]], [1000, 1000, 1000]],
    [[[1000, 1, 1], [1, 1000, 1], [1, 1, 1000]], [1000, 1000, 1000]],
    # Each target value is there, but one only in an entry that overshoots.
    [[[5, 1, 1], [1, 5, 1], [6, 1, 5]], [5, 5, 5]],
]


def valid(triplets, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(triplets) <= 10**5
        and len(target) == 3
        and all(len(t) == 3 for t in triplets)
        and all(1 <= v <= 1000 for t in [target, *triplets] for v in t)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 6_000
    target = [900, 900, 900]
    rest = [[rng.randint(1, 899) for _ in range(3)] for _ in range(n - 3)]
    # The three entries that matter are the last ones.
    yield [rest + [[900, 1, 1], [1, 900, 1], [1, 1, 900]], target]
    # One position is only matched by entries that overshoot elsewhere.
    yield [rest + [[900, 1, 1], [1, 900, 1], [901, 1, 900]], target]
