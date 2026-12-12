"""Invert Binary Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 3, 8, 1, 4]],
    [[1, 2]],
    [[]],
]

CASES = [
    [[0]],
    [[1, None, 2]],
    [[-100, 100, -100]],
    [[7, 7, 7, 7, None, None, 7]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [x for x in root if x is not None]
    return len(values) <= 100 and all(-100 <= x <= 100 for x in values)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = [rng.randint(-100, 100) for _ in range(100)]
    yield [values]
    # A chain down the left side.
    yield [values[:1] + [x for value in values[1:] for x in (value, None)]]
