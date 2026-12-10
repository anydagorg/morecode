"""Subtree of Another Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[8, 3, 10, 1, 6], [3, 1, 6]],
    [[8, 3, 10, 1, 6, None, None, 0], [3, 1, 6]],
    [[12], [2]],
]

CASES = [
    [[-(10**4)], [-(10**4)]],
    # The whole tree.
    [[1, 2, 3], [1, 2, 3]],
    # Same values in preorder, different shape.
    [[1, 1], [1, None, 1]],
    # `subRoot` is larger than `root`.
    [[1], [1, 2]],
    [[5, 5, 5, 5, 5, 5, 5], [5, 5, 5]],
    # A missing child matters.
    [[4, 1, 2], [4, 1]],
]


def valid(root, subRoot) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    for tree, most in ((root, 2000), (subRoot, 1000)):
        values = [x for x in tree if x is not None]
        if not 1 <= len(values) <= most or not all(
            -(10**4) <= x <= 10**4 for x in values
        ):
            return False
    return True


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def chain(values):
        return values[:1] + [x for value in values[1:] for x in (None, value)]

    # Nearly matches at every node, and truly nowhere: the difference is at the very bottom.
    yield [chain([1] * 2000), chain([1] * 999 + [2])]
    # The copy is the bottom half of the chain.
    yield [chain([1] * 1999 + [2]), chain([1] * 999 + [2])]
    values = [rng.randint(-(10**4), 10**4) for _ in range(2000)]
    # In a level-order list of a complete tree, node i has children 2i + 1 and 2i + 2.
    level, width, sub = 3, 1, []
    while level < len(values):
        sub += values[level : level + width]
        level, width = 2 * level + 1, 2 * width
    yield [values, sub]
