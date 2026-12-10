"""Reverse Bits: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [5],
    [2147483648],
    [4294901760],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [0],
    [1],
    [2**31 - 1],
    [2**32 - 2],
    [2**32 - 1],
    [0x55555555],
    [0xAAAAAAAA],
]


def valid(n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 0 <= n <= 2**32 - 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    for _ in range(5):
        yield [rng.randint(2**31, 2**32 - 1)]
