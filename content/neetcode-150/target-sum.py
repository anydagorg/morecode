"""Target Sum: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 3, 5], 0],
    [[1, 2, 3], 2],
    [[0, 0, 4], 4],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[7], -7],
    [[7], 0],
    [[0], 0],
    [[1000], -1000],
    # The target is out of reach, below and above.
    [[1, 1], -1000],
    [[1, 1], 1000],
    # The parity of the total is wrong for the target.
    [[2, 4, 6], 3],
    # A negative target beyond the sum, with the right parity.
    [[1, 2], -5],
]


def valid(nums, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(nums) <= 20
        and all(0 <= x <= 1000 for x in nums)
        and sum(nums) <= 1000
        and -1000 <= target <= 1000
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Every one of the 2^20 choices gives 0.
    yield [[0] * 20, 0]
    yield [[50] * 20, 0]
    # Many distinct totals: powers of two, then values that fill the sum up to about 1000.
    yield [[1, 2, 4, 8, 16, 32, 64, 128, 256] + [44] * 11, 1]
    cuts = sorted(rng.sample(range(1, 1000), 19))
    yield [[b - a for a, b in zip([0] + cuts, cuts + [1000])], 0]
    yield [[rng.randint(0, 50) for _ in range(20)], -20]
