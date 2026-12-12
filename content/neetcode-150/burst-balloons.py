"""Burst Balloons: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 4, 3]],
    [[7]],
    [[5, 0, 5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[100]],
    [[0, 0, 0]],
    [[100, 100]],
    # A short row of very different values.
    [[9, 76, 64, 21, 3]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 300 and all(0 <= x <= 100 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[rng.randint(0, 100) for _ in range(300)]]
    # The largest possible answer.
    yield [[100] * 300]
