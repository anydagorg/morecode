"""Two Sum II - Input Array Is Sorted: the inputs of its cases (scripts/content/build_cases.py)."""

from collections import Counter
from itertools import pairwise

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 5, 8, 12, 19], 20],
    [[-7, -3, 0, 4, 9], 1],
    [[6, 6], 12],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[-1000, 0], -1000],
    [[0, 1000], 1000],
    [[-500, -500], -1000],
    [[500, 500], 1000],
    [[-1000, 1000], 0],
    [[0, 0, 3, 4], 0],
    [[1, 2, 3, 4, 4], 8],
    [[-1000, -5, 0, 2, 999], -1],
]


def valid(numbers, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not 2 <= len(numbers) <= 3 * 10**4 or not -1000 <= target <= 1000:
        return False
    if not all(-1000 <= x <= 1000 for x in numbers):
        return False
    if any(a > b for a, b in pairwise(numbers)):
        return False
    # The guarantee: exactly one pair of positions adds up to target.
    seen: Counter = Counter()
    pairs = 0
    for x in numbers:
        pairs += seen[target - x]
        seen[x] += 1
    return pairs == 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 3 * 10**4
    # The pair is the last two items, then the first two.
    yield [[0] * (n - 2) + [500, 500], 1000]
    yield [[-500, -500] + [0] * (n - 2), -1000]
    # Even values, one odd one and its only partner, for an odd target.
    for target in (1, -999):
        odd = rng.randrange(-499, 0, 2)
        partner = target - odd
        evens = [x for x in range(-1000, 1001, 2) if x != partner]
        yield [
            sorted([rng.choice(evens) for _ in range(18_000)] + [odd, partner]),
            target,
        ]
