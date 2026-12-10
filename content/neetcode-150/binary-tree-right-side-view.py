"""Binary Tree Right Side View: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 2, 7, None, 3, None, 8]],
    [[1, 2, 3, 4, 5, None, None, 6]],
    [[]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[-100]],
    [[1, 2]],
    [[1, None, 2]],
    [[7, 7, 7, 7, 7, 7, 7]],
    [[1, 2, 3, None, 4, None, None, 5]],
]


def valid(root) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [v for v in root if v is not None]
    return len(values) <= 100 and all(-100 <= v <= 100 for v in values)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def value():
        return rng.randint(-100, 100)

    # A complete tree of 100 nodes.
    yield [[value() for _ in range(100)]]
    # Chains going each way.
    for gap_first in (True, False):
        root = [value()]
        for _ in range(99):
            root += [None, value()] if gap_first else [value(), None]
        while root[-1] is None:
            root.pop()
        yield [root]
    # A short right chain beside a long left one, which shows through below it.
    root = [value(), value(), value()]
    root += [
        value(),
        None,
        None,
        value(),
    ]  # level 3: the left chain, then the right one
    for _ in range(9):
        root += [value(), None, None, value()]
    root += [value(), None, None, None]  # the right chain ends here
    for _ in range(50):
        root += [value(), None]
    while root[-1] is None:
        root.pop()
    yield [root]
