"""Kth Largest Element in an Array: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 2, 9, 4, 1], 2],
    [[5, 8, 8, 3, 5, 8], 3],
    [[-4], 1],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[10000, -10000], 1],
    [[10000, -10000], 2],
    [[6, 6, 6, 6], 4],
    [[2, 2, 3, 3], 3],
    [[-1, -2, -3, -4, -5], 5],
]


def valid(nums, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= k <= len(nums) <= 10**5 and all(-(10**4) <= x <= 10**4 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = [rng.randint(-10_000, 10_000) for _ in range(18_000)]
    yield [values, 1]
    yield [values, 9_000]
    yield [values, 18_000]
    # Already in order, and all equal: the bad inputs for a careless quickselect.
    yield [sorted(values), 50]
    yield [[7] * 20_000, 10_000]
