"""Kth Largest Element in a Stream: the inputs of its cases (scripts/content/build_cases.py). No
source has any, so they are all here. A case's arguments are k, nums, then the calls.
"""

import random

TOP = 10**4


def adds(*values):
    return [["add", value] for value in values]


def stream(rng, k, size, count, low, high):
    """A case with `size` numbers to start with and `count` calls."""
    nums = [rng.randint(low, high) for _ in range(size)]
    return [k, nums, adds(*(rng.randint(low, high) for _ in range(count)))]


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [3, [8, 2, 5], adds(1, 6, 9)],
    [2, [4], adds(4, 10, 7)],
    [1, [], adds(-3, -8, 0)],
]


def _edges():
    """Inputs of our own: k at both ends, repeats, extremes, rising and falling, random."""
    yield [1, [5], adds(4, 5, 6)]
    # k is one more than the numbers: the answer is the minimum at first.
    yield [4, [10, 30, 20], adds(40, 5, 25, 50)]
    # k is the whole start: every add pushes the answer up or leaves it.
    yield [3, [1, 2, 3], adds(0, 4, 5, 6, 2)]
    yield [2, [7, 7, 7], adds(7, 7, 8, 8, 6)]
    yield [1, [-TOP, TOP], adds(-TOP, TOP, 0)]
    yield [3, [-TOP, -TOP], adds(-TOP, TOP, TOP, TOP)]
    yield [2, [0], adds(*range(1, 12))]
    yield [2, [100], adds(*range(11, 0, -1))]
    rng = random.Random("morecode:kth:small")
    for k, size, count, low, high in (
        (1, 3, 8, -5, 5),
        (2, 4, 10, 0, 3),
        (3, 2, 12, -10, 10),
        (5, 8, 20, -100, 100),
        (10, 20, 30, -TOP, TOP),
        (4, 30, 40, -3, 3),
        (20, 19, 60, -1000, 1000),
    ):
        for _ in range(3):
            yield stream(rng, k, size, count, low, high)


CASES = list(_edges())


def valid(k, nums, calls) -> bool:
    """The constraints of problem.md."""
    return (
        len(nums) <= TOP
        and 1 <= k <= len(nums) + 1
        and len(calls) <= TOP
        and all(-TOP <= n <= TOP for n in nums + [val for _, val in calls])
    )


def large(rng):
    """Thousands of numbers and calls, each case under 128 KiB."""
    yield stream(rng, 100, 6000, 4000, -TOP, TOP)
    yield stream(rng, 5000, 5000, 4000, -TOP, TOP)
    yield stream(rng, 1, 0, 5000, -TOP, TOP)
    # Every value is a new largest.
    yield [3000, list(range(-TOP, -TOP + 4000)), adds(*range(0, 4400))]


# A second solution of our own: all the numbers kept sorted.
ALTERNATIVE = """
class KthLargest:
    def __init__(self, k, nums):
        self.k = k
        self.numbers = sorted(nums)

    def add(self, val):
        insort(self.numbers, val)
        return self.numbers[len(self.numbers) - self.k]
"""
