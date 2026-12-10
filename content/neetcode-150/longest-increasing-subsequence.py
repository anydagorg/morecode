"""Longest Increasing Subsequence: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 2, 8, 6, 3, 6, 9, 5]],
    [[4, 4, 4]],
    [[-1, 3, 4, 5, 2, 2]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[-(10**4), 10**4]],
    [[10**4, -(10**4)]],
    [[1, 2, 2, 2, 3]],
    # Taking every value as soon as it increases gives the wrong length.
    [[1, 100, 2, 3, 4]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 2500 and all(-(10**4) <= x <= 10**4 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The answer is the whole list, and then a single element.
    yield [list(range(-1250, 1250))]
    yield [list(range(1250, -1250, -1))]
    yield [[7] * 2500]
    yield [[rng.randint(-(10**4), 10**4) for _ in range(2500)]]
    # Rising on the whole, with noise.
    yield [[i * 3 + rng.randint(-200, 200) for i in range(2500)]]
