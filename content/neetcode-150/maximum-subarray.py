"""Maximum Subarray: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, -7, 3, -1, 5, -4]],
    [[-6, -2, -9]],
    [[2, 6, 1]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[-(10**4)]],
    [[10**4]],
    [[0]],
    [[0, 0, 0, 0]],
    [[5, -100, 5]],
    [[8, -1, -1, 8]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 10**5 and all(-(10**4) <= x <= 10**4 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[rng.randint(-(10**4), 10**4) for _ in range(10_000)]]
    # The whole list is the best run.
    yield [[10**4] * 10_000]
    # All negative: the answer is the one largest element, near the end.
    values = [rng.randint(-(10**4), -2) for _ in range(10_000)]
    values[-7] = -1
    yield [values]
    # A long winning run that has to cross many small dips.
    yield [[rng.choice((-90, 100)) for _ in range(10_000)]]
