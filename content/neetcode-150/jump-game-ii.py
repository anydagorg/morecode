"""Jump Game II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 4, 1, 1, 3, 1, 1]],
    [[3, 0, 0, 5, 0, 0]],
    [[0]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1, 0]],
    [[1000, 0]],
    [[1, 1, 1, 1, 1]],
    # Always taking the longest hop is not best here.
    [[3, 1, 5, 0, 1, 1, 1, 1, 1]],
    # The only way on is exactly one landing spot each time.
    [[3, 0, 0, 3, 0, 0, 3, 0, 0, 0]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= len(nums) <= 10**4 and all(0 <= x <= 1000 for x in nums)):
        return False
    farthest = 0
    for i, x in enumerate(nums):
        if i > farthest:
            return False
        farthest = max(farthest, i + x)
    return True


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The most jumps possible.
    yield [[1] * 10_000]
    # The widest ranges, the most work for a table of jump counts.
    yield [[1000] * 10_000]
    # Mostly dead ends, with a long enough hop every so often to get past them.
    nums = [rng.choice([0, 0, 0, 1, 2]) for _ in range(10_000)]
    for i in range(0, 10_000, 40):
        nums[i] = rng.randint(40, 80)
    yield [nums]
