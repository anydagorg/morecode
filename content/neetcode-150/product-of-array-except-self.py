"""Product of Array Except Self: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 3, 4, 5]],
    [[-2, 1, 0, 4, -1]],
    [[6, -7]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0, 0]],
    [[0, 5]],
    [[-30, 30]],
    [[3, 0, 4, 0, 5]],
    [[1, 1, 1, 1, 1, 1]],
    [[-1, -1, -1]],
    # 2^30 is the largest power of two that fits.
    [[2] * 30],
]


def fits(x) -> bool:
    return -(2**31) <= x < 2**31


def running(values):
    """1, then the product of each leading part of `values`; None once one leaves 32 bits."""
    products = [1]
    for x in values:
        products.append(products[-1] * x)
        if not fits(products[-1]):
            return None
    return products


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (2 <= len(nums) <= 10**5 and all(-30 <= x <= 30 for x in nums)):
        return False
    prefix = running(nums)
    suffix = running(reversed(nums))
    if prefix is None or suffix is None:
        return False
    return all(fits(a * b) for a, b in zip(prefix, reversed(suffix[:-1])))


def spaced(rng, factors, n):
    """Ones and minus ones of length `n`, with `factors` at random positions."""
    nums = rng.choices([1, -1], k=n)
    for i, x in zip(rng.sample(range(n), len(factors)), factors):
        nums[i] = x
    return nums


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The whole product is near the top of 32 bits, spread over a long list.
    yield [spaced(rng, [30, 29, -23, 19, 17, 4, 2], 8_000)]
    # One zero: only its position has a non-zero answer.
    yield [spaced(rng, [0, 30, -30, 29, 7, 11], 8_000)]
    yield [spaced(rng, [0, 0], 8_000)]
