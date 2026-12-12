"""Min Cost Climbing Stairs: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[3, 8, 2]],
    [[5, 1, 6, 1, 7, 1]],
    [[4, 4]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0, 0]],
    [[999, 0]],
    [[999, 999, 999]],
    # Taking the cheaper next step every time is not optimal.
    [[1, 2, 100, 1]],
]


def valid(cost) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 2 <= len(cost) <= 1000 and all(0 <= x <= 999 for x in cost)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[rng.randint(0, 999) for _ in range(1000)]]
    yield [[999] * 1000]
    yield [[rng.choice((0, 999)) for _ in range(999)]]
