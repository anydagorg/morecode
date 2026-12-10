"""Binary Search: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[-8, -3, 1, 6, 10, 14, 21], 14],
    [[2, 5, 9, 11], 7],
    [[42], 42],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[42], -42],
    [[-9999, 9999], -9999],
    [[-9999, 9999], 9999],
    [[1, 3], 2],
    [[10, 20, 30], 5],
    [[10, 20, 30], 35],
]


def valid(nums, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(nums) <= 10**4
        and all(-(10**4) < x < 10**4 for x in [*nums, target])
        and all(a < b for a, b in zip(nums, nums[1:]))
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    nums = sorted(rng.sample(range(-9999, 10_000), 10_000))
    yield [nums, nums[0]]
    yield [nums, nums[-1]]
    yield [nums, nums[7_321]]
    missing = sorted(set(range(-9999, 10_000)) - set(nums))
    yield [nums, missing[len(missing) // 2]]
