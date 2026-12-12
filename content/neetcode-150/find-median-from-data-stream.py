"""Find Median from Data Stream: the inputs of its cases (scripts/content/build_cases.py). No
source has any, so they are all here. A case's one argument is its calls.
"""

import random


def stream(numbers, every=1):
    """The calls that add `numbers`, asking for the median after every `every` of them."""
    out = []
    for i, number in enumerate(numbers, 1):
        out.append(["addNum", number])
        if i % every == 0 or i == len(numbers):
            out.append(["findMedian"])
    return out


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[["addNum", 5], ["addNum", 2], ["findMedian"], ["addNum", 9], ["findMedian"]]],
    [stream([-4, -4, 7])],
    [stream([1, 2, 3, 4], every=4)],
]


def _edges():
    """Inputs of our own: one number, orders that unbalance the halves, and random streams."""
    yield [stream([0])]
    yield [[["addNum", 3], ["findMedian"], ["findMedian"]]]
    yield [stream([-100000, 100000])]
    yield [stream([-100000, -99999])]
    yield [stream(list(range(1, 12)))]
    yield [stream(list(range(11, 0, -1)))]
    # Each number lands on the other side of the middle from the one before.
    yield [stream([10, -10, 20, -20, 30, -30, 40, -40])]
    yield [stream([6] * 9)]
    yield [stream([1, 1, 2, 2, 3, 3, 2, 2, 1, 1])]
    yield [stream([5, 15, 1, 3, 8, 7, 9, 10, 20, 12])]
    rng = random.Random("morecode:median:small")
    for count, top in ((5, 3), (9, 100), (16, 5), (25, 100000), (40, 20), (60, 100000)):
        for every in (1, 3):
            yield [stream([rng.randint(-top, top) for _ in range(count)], every)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    if len(calls) > 5 * 10**4:
        return False
    added = 0
    for name, *args in calls:
        if name == "addNum":
            if not -(10**5) <= args[0] <= 10**5:
                return False
            added += 1
        elif not added:
            return False
    return True


def large(rng):
    """Thousands of numbers with the median asked often, each case under 128 KiB."""
    yield [stream([rng.randint(-(10**5), 10**5) for _ in range(2400)])]
    yield [stream(list(range(-1200, 1200)))]
    yield [stream(list(range(100000, 97600, -1)))]
    yield [stream([rng.randint(-3, 3) for _ in range(2400)])]
    yield [stream([rng.randint(-(10**5), 10**5) for _ in range(4500)], every=10)]


# A second solution of our own: a sorted list.
ALTERNATIVE = """
class MedianFinder:
    def __init__(self):
        self.numbers = []

    def addNum(self, num):
        insort(self.numbers, num)

    def findMedian(self):
        n = len(self.numbers)
        return (self.numbers[(n - 1) // 2] + self.numbers[n // 2]) / 2
"""
