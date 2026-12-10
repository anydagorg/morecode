"""Diameter of Binary Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 3, 9, 1, 4]],
    [[1, 2, None, 3, 4, 5, None, None, 6]],
    [[8]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1, 2]],
    [[1, None, 2]],
    [[1, 2, 3]],
    [[-100, -100, -100, -100, None, None, -100]],
    [[1, 2, None, 3, None, 4, None, 5]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [v for v in root if v is not None]
    return 1 <= len(values) <= 10**4 and all(-100 <= v <= 100 for v in values)


def level_order(children, rng):
    """The level-order list of the tree `children`: {node: (left, right)}, rooted at node 0."""
    out, queue = [], [0]
    for node in queue:
        if node is None:
            out.append(None)
        else:
            out.append(rng.randint(-9, 9))
            queue += children.get(node, (None, None))
    while out[-1] is None:
        out.pop()
    return out


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 10_000
    # A complete tree.
    yield [[rng.randint(-100, 100) for _ in range(n)]]
    # A chain, the worst shape for recomputing heights.
    yield [level_order({i: (None, i + 1) for i in range(n - 1)}, rng)]
    # The longest path bends below the root: a short stem, then two long chains.
    stem, half = 10, (n - 11) // 2
    children = {i: (i + 1, None) for i in range(stem)}
    left, right = stem + 1, stem + 1 + half
    children[stem] = (left, right)
    children |= {i: (i + 1, None) for i in range(left, left + half - 1)}
    children |= {i: (None, i + 1) for i in range(right, right + half - 1)}
    yield [level_order(children, rng)]
    # A random shape.
    children, free = {}, [(0, 0), (0, 1)]
    for node in range(1, 5_000):
        parent, side = free.pop(rng.randrange(max(0, len(free) - 4), len(free)))
        slots = list(children.get(parent, (None, None)))
        slots[side] = node
        children[parent] = tuple(slots)
        free += [(node, 0), (node, 1)]
    yield [level_order(children, rng)]
