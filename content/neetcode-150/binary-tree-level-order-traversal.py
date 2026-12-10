"""Binary Tree Level Order Traversal: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 2, 9, 1, None, 8, 12]],
    [[4, None, 5, None, 6]],
    [[]],
]

CASES = [
    [[0]],
    [[-1000, 1000, -1000]],
    [[3, 3, 3, 3, 3, 3, 3]],
    # The deepest level is reached through the left side only.
    [[1, 2, 3, 4, None, None, None, 5]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [x for x in root if x is not None]
    return len(values) <= 2000 and all(-1000 <= x <= 1000 for x in values)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = [rng.randint(-1000, 1000) for _ in range(2000)]
    yield [values]
    # A chain: 2000 levels, deeper than Python's default recursion limit.
    yield [values[:1] + [x for value in values[1:] for x in (None, value)]]
