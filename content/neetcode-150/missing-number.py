"""Missing Number: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 0, 4, 1]],
    [[0, 1, 2]],
    [[1]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[1, 2]],
    [[2, 0]],
    [[5, 4, 3, 2, 1]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    n = len(nums)
    return 1 <= n <= 10**4 and all(0 <= x <= n for x in nums) and len(set(nums)) == n


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 10**4
    # Missing: the smallest, the largest, and one in the middle; shuffled and reversed.
    for missing in (0, n, rng.randrange(1, n)):
        nums = [x for x in range(n + 1) if x != missing]
        rng.shuffle(nums)
        yield [nums]
    yield [[x for x in range(n, -1, -1) if x != 1]]
