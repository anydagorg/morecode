"""Container With Most Water: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 7, 3, 8, 4, 6]],
    [[3, 3]],
    [[1, 2, 9, 9, 2, 1]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0, 0]],
    [[0, 10_000]],
    [[10_000, 10_000]],
    # The best pair is two tall neighbours.
    [[1, 1, 10_000, 10_000, 1, 1]],
    [[5, 5, 5, 5, 5]],
    # Equal walls at both ends of the search.
    [[4, 9, 1, 1, 9, 4]],
]


def valid(height) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 2 <= len(height) <= 10**5 and all(0 <= h <= 10**4 for h in height)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [rng.choices(range(10_001), k=20_000)]
    # A slope: the best pair is neither the widest nor the tallest.
    yield [[i // 2 for i in range(20_000)]]
    # Two tall walls close together in the middle of low ones.
    walls = rng.choices(range(3), k=20_000)
    walls[9_990] = walls[10_010] = 10_000
    yield [walls]
