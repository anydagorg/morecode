"""Reverse Integer: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [4821],
    [-9300],
    [2000000008],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [0],
    [7],
    [-7],
    [10],
    [-(2**31)],
    [2**31 - 1],
    # The largest reversals that still fit.
    [1463847412],
    [-1463847412],
    # Just past the limit on each side.
    [1563847412],
    [-1563847412],
    [1000000003],
    [-1000000003],
]


def valid(x) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return -(2**31) <= x <= 2**31 - 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    for _ in range(3):
        yield [rng.randint(10**9, 2**31 - 1)]
        yield [-rng.randint(10**9, 2**31)]
