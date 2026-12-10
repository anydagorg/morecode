"""Find the Duplicate Number: the inputs of its cases (scripts/content/build_cases.py)."""

from collections import Counter

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 2, 5, 1, 3, 5]],
    [[2, 2, 2, 2]],
    [[1, 4, 3, 4, 2]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1, 1]],
    [[1, 1, 2]],
    [[2, 1, 2]],
    [[1, 1, 1, 1, 1]],
    # The repeat is the largest value, and values are missing.
    [[5, 5, 5, 1, 2, 5]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    n = len(nums) - 1
    return (
        1 <= n <= 10**5
        and all(1 <= x <= n for x in nums)
        and sum(count > 1 for count in Counter(nums).values()) == 1
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 15_000
    # One extra copy, both at the end: a scan of pairs finds it last.
    values = list(range(1, n + 1))
    rng.shuffle(values)
    yield [values + [values[-1]]]
    # The same in increasing order: one long chain with a loop of one at its end.
    yield [list(range(1, n + 1)) + [n]]
    # A repeat that fills half of the list.
    mixed = rng.sample(range(1, n + 1), n // 2)
    repeat = mixed[0]
    mixed += [repeat] * (n + 1 - len(mixed))
    rng.shuffle(mixed)
    yield [mixed]
    yield [[7_777] * (n + 1)]
