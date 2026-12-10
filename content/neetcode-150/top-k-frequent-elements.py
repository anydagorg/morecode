"""Top K Frequent Elements: the inputs of its cases (scripts/content/build_cases.py)."""

from collections import Counter

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 7, 3, 7, 3, 9], 2],
    [[-4], 1],
    [[5, 2, 2, 8, 8, 8, 5, 5, 5], 1],
]

# Inputs of our own: the edges no source covers.
CASES = [
    # k is the number of distinct values, so ties do not matter.
    [[3, 1, 2], 3],
    [[-10_000, 10_000, -10_000], 1],
    [[6, 6, 6, 6, 6], 1],
    # A tie above the cut, but not across it.
    [[1, 1, 2, 2, 3], 2],
    [[0, 0, 0, -1, -1, 4], 2],
]


def valid(nums, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= len(nums) <= 10**5 and all(-(10**4) <= x <= 10**4 for x in nums)):
        return False
    counts = sorted(Counter(nums).values(), reverse=True)
    # Unique answer: the k-th and (k+1)-th highest counts differ.
    return 1 <= k <= len(counts) and (k == len(counts) or counts[k - 1] > counts[k])


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Many distinct values, so counting each of them with a pass of its own is too slow.
    values = rng.sample(range(-10_000, 10_001), 9_000)
    nums = values + values[:25] * 20
    rng.shuffle(nums)
    yield [nums, 25]
    # Counts 1, 2, ..., 140: every bucket distinct.
    values = rng.sample(range(-10_000, 10_001), 140)
    nums = [v for count, v in enumerate(values, 1) for _ in range(count)]
    rng.shuffle(nums)
    yield [nums, 70]
    values = rng.sample(range(-10_000, 10_001), 10_000)
    yield [values, 10_000]
