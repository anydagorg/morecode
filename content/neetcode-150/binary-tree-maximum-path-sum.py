"""Binary Tree Maximum Path Sum: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 7, -5]],
    [[-6, 5, 14, None, None, 9, 3]],
    [[-8, -2, -11]],
]

CASES = [
    [[-1000]],
    [[0]],
    [[-1000, -1000, -1000]],
    [[1000, 1000, 1000]],
    # The best path runs through a negative node.
    [[-1, 10, 10]],
    # The best path turns well below the root and does not use its parent.
    [[1, -100, None, 5, None, 20, 30]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [x for x in root if x is not None]
    return 1 <= len(values) <= 3 * 10**4 and all(-1000 <= x <= 1000 for x in values)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def chain(values):
        return values[:1] + [x for value in values[1:] for x in (None, value)]

    # Complete trees.
    yield [[rng.randint(-1000, 1000) for _ in range(15_000)]]
    yield [[1000] * 15_000]
    yield [[rng.randint(-1000, -1) for _ in range(15_000)]]
    # Deep chains: recomputing the downward sums at every node is O(n²).
    yield [chain([rng.randint(1, 1000) for _ in range(8_000)])]
    yield [chain([rng.randint(-1000, 1000) for _ in range(8_000)])]
