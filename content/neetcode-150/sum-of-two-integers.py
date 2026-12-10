"""Sum of Two Integers: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [5, 9],
    [-8, 3],
    [7, -7],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [0, 0],
    [0, -1],
    [-1, 0],
    [1, -1],
    [-1, -1],
    [-1, 1000],
    [1000, -1],
    [-1000, 1],
    [1, -1000],
    [-12, -30],
    [511, 513],
    [-512, 511],
]


def valid(a, b) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return -1000 <= a <= 1000 and -1000 <= b <= 1000


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [1000, 1000]
    yield [-1000, -1000]
    yield [1000, -1000]
    yield [-1000, 1000]
    for _ in range(6):
        yield [rng.randint(-1000, 1000), rng.randint(-1000, 1000)]
