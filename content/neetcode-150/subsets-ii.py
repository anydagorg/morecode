"""Subsets II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 7, 4]],
    [[3, 3, 3]],
    [[-2, 5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[-10, 10, -10, 10]],
    [[2, 1, 2, 1, 2]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 10 and all(-10 <= x <= 10 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [rng.sample(range(-10, 11), 10)]
    yield [[-10] * 10]
    yield [[rng.choice([-1, 0, 1]) for _ in range(10)]]
