"""House Robber: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 1, 2, 7]],
    [[3, 10, 3, 1, 2]],
    [[5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[400, 400]],
    [[0, 0, 0, 0, 0]],
    [[9, 1, 1, 9]],
    [[2, 3, 2]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 100 and all(0 <= x <= 400 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[400] * 100]
    yield [[rng.randint(0, 400) for _ in range(100)]]
    # Taking every other house is wrong here: the big values sit three apart.
    yield [[400 if i % 3 == 0 else rng.randint(0, 5) for i in range(100)]]
