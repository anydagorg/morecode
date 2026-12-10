"""Count Good Nodes in Binary Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 3, 8, 6, None, 7, 9]],
    [[2, 2, None, 1, 4]],
    [[-7]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[-10000, -10000, -10000]],
    [[10000, -10000, 10000]],
    [[-1, -2, -3]],
    [[-5, None, -4, None, -3]],
    [[3, 1, None, 2]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [v for v in root if v is not None]
    return 1 <= len(values) <= 10**5 and all(-(10**4) <= v <= 10**4 for v in values)


def chain(values):
    """The level-order list of a tree that only goes right, with `values` from the top."""
    out = [values[0]]
    for v in values[1:]:
        out += [None, v]
    return out


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # A wide complete tree of 18,000 nodes.
    yield [[rng.randint(-10_000, 10_000) for _ in range(18_000)]]
    # Chains: every node good, then only the root.
    yield [chain(list(range(-5_000, 5_000)))]
    yield [chain(list(range(5_000, -5_000, -1)))]
    # All equal, so every node is good.
    yield [[7] * 20_000]
