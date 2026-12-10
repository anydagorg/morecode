"""Sliding Window Maximum: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 2, 7, 1, 3, 6, 5], 3],
    [[9, 8, 7, 6], 2],
    [[-5, -2, -9], 3],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0], 1],
    [[10**4, -(10**4)], 1],
    [[-(10**4), 10**4], 2],
    [[5, 5, 5, 5, 5], 2],
    # The maximum leaves the window while an equal one stays.
    [[3, 3, 1, 1, 1], 2],
    [[1, 2, 3, 4, 5, 6], 3],
    [[6, 5, 4, 3, 2, 1], 3],
]


def valid(nums, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(nums) <= 10**5
        and all(-(10**4) <= x <= 10**4 for x in nums)
        and 1 <= k <= len(nums)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 10**4
    values = [rng.randint(-(10**4), 10**4) for _ in range(n)]
    # A wide window punishes recomputing each maximum.
    yield [values, n // 2]
    yield [values, 50]
    # Falling values keep the most candidates; rising ones replace them all every step.
    yield [list(range(n // 2, -n // 2, -1)), n // 2]
    yield [list(range(-n // 2, n // 2)), n // 2]
    yield [[10**4] * n, n // 2]
    yield [values, 1]
    yield [values, n]
