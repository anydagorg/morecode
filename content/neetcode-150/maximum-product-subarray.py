"""Maximum Product Subarray: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[3, -1, 4, 5]],
    [[-2, 3, -4]],
    [[-3, 0, -2]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[-10]],
    [[10]],
    [[-1, -1]],
    [[0, 0, 0]],
    [[-2, -3, -4]],
    [[-5, 0]],
    # The largest products the 32-bit guarantee allows.
    [[10] * 9],
    # The whole list multiplies to -2**31, the smallest value allowed.
    [[-2] * 31],
]


def fits(nums) -> bool:
    """Whether every run's product is a signed 32-bit integer.

    `high` and `low` are the extreme products of the runs ending here, so they bound them all.
    """
    high = low = 1
    for x in nums:
        a, b = high * x, low * x
        high, low = max(x, a, b), min(x, a, b)
        if high > 2**31 - 1 or low < -(2**31):
            return False
    return True


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(nums) <= 2 * 10**4 and all(-10 <= x <= 10 for x in nums) and fits(nums)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 2 * 10**4
    yield [[1] * n]
    yield [[-1] * (n - 1)]

    def signs(count: int, bigs: int) -> list[int]:
        """Ones of either sign, with `bigs` values of size 2 among them."""
        values = [rng.choice((1, -1)) for _ in range(count)]
        for i in rng.sample(range(count), bigs):
            values[i] *= 2
        return values

    # No zero: one long stretch whose product stays within 2**30.
    yield [signs(n, 30)]
    # Many stretches between zeros, each with a product of its own.
    blocks: list[int] = []
    while len(blocks) < n - 100:
        blocks += signs(99, rng.randint(10, 30)) + [0]
    yield [blocks]
