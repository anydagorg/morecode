"""Counting Bits: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [4],
    [7],
    [0],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1],
    [2],
    [15],
    [16],
    [1023],
    [1024],
]


def valid(n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 0 <= n <= 10**5


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The answer has n + 1 entries, so n = 10^5 would not fit in a case file.
    yield [rng.randint(9_000, 10_000)]
    yield [2**15 - 1]
    yield [40_000]
