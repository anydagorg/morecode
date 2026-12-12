"""Single Number: the inputs of its cases (scripts/content/build_cases.py)."""

from collections import Counter

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[6, 3, 6]],
    [[-4, 9, 2, 9, -4]],
    [[17]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[-30_000]],
    [[30_000, -30_000, 30_000]],
    [[0, 5, 5]],
    [[8, 8, 0]],
    [[-1, -1, -2]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(nums) <= 3 * 10**4
        and all(-3 * 10**4 <= x <= 3 * 10**4 for x in nums)
        and sorted(Counter(nums).values()) == [1] + [2] * (len(nums) // 2)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = rng.sample(range(-30_000, 30_001), 7_501)
    nums = values[:-1] * 2
    rng.shuffle(nums)
    # The single value is last, so a search from the front goes through everything.
    yield [nums + values[-1:]]
    yield [values[-1:] + nums]
