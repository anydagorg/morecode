"""Number of 1 Bits: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [13],
    [64],
    [255],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1],
    [2],
    [3],
    [2**30],
    [2**30 - 1],
    [2**31 - 1],
    [0x55555555],
    [0x2AAAAAAA],
]


def valid(n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= n <= 2**31 - 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # One zero among 31 ones, and random values with the top bit set.
    yield [2**31 - 1 - 2**15]
    for _ in range(4):
        yield [rng.randint(2**30, 2**31 - 1)]
