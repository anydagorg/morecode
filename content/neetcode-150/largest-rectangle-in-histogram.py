"""Largest Rectangle in Histogram: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[1, 5, 6, 4, 2]],
    [[4, 0, 3, 3, 3]],
    [[1, 2, 3, 4, 5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[10**4]],
    [[0, 0, 0]],
    [[10**4, 10**4]],
    [[5, 4, 3, 2, 1]],
    [[7, 7, 7, 7, 7]],
    # The answer spans the whole chart, or is one tall bar.
    [[9, 1, 9, 9, 1, 9, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
    [[1, 1, 100, 1, 1]],
]


def valid(heights) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(heights) <= 10**5 and all(0 <= h <= 10**4 for h in heights)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 15_000
    values = [rng.randint(0, 10**4) for _ in range(n)]
    yield [values]
    # Sorted bars keep the whole stack open, and defeat splitting at the lowest bar.
    yield [sorted(values)]
    yield [sorted(values, reverse=True)]
    yield [[10**4] * n]
    yield [[rng.randint(9000, 10**4) for _ in range(n)]]
