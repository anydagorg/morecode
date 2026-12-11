"""Happy Number: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [23],
    [4],
    [7],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1],
    [2],
    [10],
    [10**9],
    [2**31 - 1],
]


def valid(n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= n <= 2**31 - 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [1_999_999_999]
    for _ in range(4):
        yield [rng.randint(10**9, 2**31 - 1)]
