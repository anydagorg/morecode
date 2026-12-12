"""Last Stone Weight: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 10, 6, 3, 8]],
    [[5, 5]],
    [[9]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1]],
    [[1000, 1]],
    [[1000] * 30],
    [[1000] * 29],
    [[1000] + [1] * 29],
]


def valid(stones) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(stones) <= 30 and all(1 <= x <= 1000 for x in stones)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    for _ in range(3):
        yield [[rng.randint(1, 1000) for _ in range(30)]]
    yield [[2**i for i in range(10)] * 3]
