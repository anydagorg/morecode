"""Longest Consecutive Sequence: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[40, 12, 9, 11, 10, 41]],
    [[2, -1, 0, 1, 1, 0]],
    [[]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[5]],
    [[7, 7, 7, 7]],
    [[-(10**9), 10**9]],
    [[10**9, 10**9 - 1, 10**9 - 2]],
    [[-(10**9), -(10**9) + 1]],
    # No two values are neighbours.
    [[10, 30, 20, 50]],
    # Two runs that one value would join.
    [[1, 2, 3, 5, 6, 7]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return len(nums) <= 10**5 and all(-(10**9) <= x <= 10**9 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # One long run, so counting upwards from every value is quadratic.
    run = list(range(-10_000, 10_000))
    rng.shuffle(run)
    yield [run]
    # A run whose start is repeated many times: loop over the set, not the list.
    yield [[0] * 10_000 + list(range(1, 10_000))]
    # Many short runs spread over the whole range.
    nums = [
        s + i for s in rng.sample(range(-(10**9), 10**9, 100), 2_000) for i in range(4)
    ]
    rng.shuffle(nums)
    yield [nums]
