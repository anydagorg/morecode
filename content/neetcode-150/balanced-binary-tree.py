"""Balanced Binary Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 3, 8, 1, None, 6, 9]],
    [[1, 2, 3, 4, None, None, None, 5]],
    [[]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[1, 2]],
    [[1, None, 2, None, 3]],
    [[-10000, 10000, -10000]],
    # Both subtrees of the root have the same height, but neither is balanced.
    [[1, 2, 2, 3, None, None, 3, 4, None, None, 4]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [v for v in root if v is not None]
    return len(values) <= 5000 and all(-(10**4) <= v <= 10**4 for v in values)


def level_order(tree, rng):
    """The level-order list of `tree`, written as nested [left, right] pairs or None."""
    out, queue = [], [tree]
    for node in queue:
        if node is None:
            out.append(None)
        else:
            out.append(rng.randint(-99, 99))
            queue += node
    while out and out[-1] is None:
        out.pop()
    return out


def sparsest(height):
    """The balanced tree of `height` with the fewest nodes (every node leans left)."""
    if height <= 0:
        return None
    return [sparsest(height - 1), sparsest(height - 2)]


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # A complete tree: balanced, so nothing can be skipped.
    yield [[rng.randint(-10_000, 10_000) for _ in range(5000)]]
    # As lopsided as a balanced tree can be: 4180 nodes, 17 levels.
    yield [level_order(sparsest(17), rng)]
    # A chain of 5000 nodes.
    chain = None
    for _ in range(5000):
        chain = [None, chain]
    yield [level_order(chain, rng)]
    # Balanced everywhere except one node far down on the last path visited.
    tree = sparsest(16)
    node = tree
    while node[1] is not None:
        node = node[1]
    node[1] = [[[None, None], None], None]
    yield [level_order(tree, rng)]
