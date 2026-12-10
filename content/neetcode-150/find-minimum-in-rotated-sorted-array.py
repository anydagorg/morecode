"""Find Minimum in Rotated Sorted Array: the inputs of its cases."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[6, 7, 9, 2, 4]],
    [[8, 10, 12, 14, 1, 3, 5]],
    [[21, 23, 25, 27]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[-5000]],
    [[1, 2]],
    [[2, 1]],
    # The minimum is the second element, then the last one.
    [[5000, -5000, -1, 0, 1]],
    [[-1, 0, 1, 5000, -5000]],
    [[3, 1, 2]],
    [[2, 3, 1]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= len(nums) <= 5000 and all(-5000 <= x <= 5000 for x in nums)):
        return False
    if len(set(nums)) != len(nums):
        return False
    # A rotated increasing list goes down at most once, counting from the last element round to
    # the first.
    return sum(a > b for a, b in zip(nums, nums[1:] + nums[:1])) <= 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    ordered = sorted(rng.sample(range(-5000, 5001), 5000))
    # Not rotated, rotated once, all but once, and somewhere in between.
    for turns in (0, 1, len(ordered) - 1, rng.randrange(2, len(ordered) - 1)):
        yield [ordered[-turns:] + ordered[:-turns]]
