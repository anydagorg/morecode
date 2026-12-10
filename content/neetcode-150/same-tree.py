"""Same Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 2, 9, None, 3], [4, 2, 9, None, 3]],
    [[6, 5], [6, None, 5]],
    [[1, 8, 3], [1, 3, 8]],
]

CASES = [
    [[], []],
    [[], [0]],
    [[0], []],
    [[-(10**4)], [10**4]],
    # One tree is the top of the other.
    [[1, 2, 3], [1, 2, 3, 4]],
    [[2, 2, 2, 2], [2, 2, 2, None, 2]],
]


def valid(p, q) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    for tree in (p, q):
        values = [x for x in tree if x is not None]
        if len(values) > 100 or not all(-(10**4) <= x <= 10**4 for x in values):
            return False
    return True


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = [rng.randint(-(10**4), 10**4 - 1) for _ in range(100)]
    yield [values, values]
    # Only the very last node differs.
    yield [values, values[:-1] + [values[-1] + 1]]
    chain = values[:1] + [x for value in values[1:] for x in (None, value)]
    yield [chain, chain]
