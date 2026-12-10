"""Search in Rotated Sorted Array: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 9, 1, 3, 5], 3],
    [[7, 9, 1, 3, 5], 8],
    [[2], 2],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[2], 3],
    [[3, 1], 1],
    [[3, 1], 3],
    [[1, 3], 3],
    [[3, 1], 2],
    # The target at each end, and each side of the cut.
    [[6, 7, 8, 1, 2, 3, 4, 5], 6],
    [[6, 7, 8, 1, 2, 3, 4, 5], 5],
    [[6, 7, 8, 1, 2, 3, 4, 5], 8],
    [[6, 7, 8, 1, 2, 3, 4, 5], 1],
    # Targets below and above every value.
    [[4, 5, 1, 2, 3], -10_000],
    [[4, 5, 1, 2, 3], 10_000],
    [[10_000, -10_000], -10_000],
]


def valid(nums, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (
        1 <= len(nums) <= 5000 and all(-(10**4) <= x <= 10**4 for x in (*nums, target))
    ):
        return False
    if len(set(nums)) != len(nums):
        return False
    # A rotated increasing list goes down at most once, counting from the last element round to
    # the first.
    return sum(a > b for a, b in zip(nums, nums[1:] + nums[:1])) <= 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Even values only, so an odd target is absent but within the range.
    ordered = sorted(rng.sample(range(-10_000, 10_001, 2), 5000))
    for turns in (0, 1, len(ordered) - 1, rng.randrange(2, len(ordered) - 1)):
        nums = ordered[-turns:] + ordered[:-turns]
        yield [nums, nums[rng.randrange(len(nums))]]
        yield [nums, rng.choice(ordered) + 1 if turns else -9_999]
