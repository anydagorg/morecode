"""House Robber II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 1, 2, 7]],
    [[6, 6, 6]],
    [[2, 9, 8, 3, 6]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[1000]],
    [[3, 8]],
    [[0, 0, 0, 0]],
    # The first and last houses are the two richest.
    [[1000, 1, 1, 1000]],
    [[1000, 0, 0, 0, 1000]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 100 and all(0 <= x <= 1000 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[1000] * 100]
    yield [[1000] * 99]
    yield [[rng.randint(0, 1000) for _ in range(100)]]
    # Rich houses at both ends of the ring, which cannot both be taken.
    yield [[1000] + [rng.randint(0, 20) for _ in range(98)] + [1000]]
