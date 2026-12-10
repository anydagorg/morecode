"""Insert Interval: the inputs of its cases (scripts/content/build_cases.py)."""

import itertools

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[1, 4], [8, 10], [15, 18]], [5, 6]],
    [[[1, 4], [8, 10], [15, 18]], [4, 9]],
    [[], [2, 2]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[], [0, 100000]],
    [[[5, 7]], [0, 4]],
    [[[5, 7]], [8, 9]],
    [[[5, 7]], [0, 5]],
    [[[5, 7]], [7, 9]],
    [[[5, 7]], [6, 6]],
    [[[1, 2], [4, 5], [7, 8]], [0, 100000]],
    [[[0, 0], [2, 2], [4, 4]], [2, 2]],
    [[[0, 0], [2, 2], [4, 4]], [1, 1]],
]


def valid(intervals, newInterval) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""

    def interval(pair):
        return len(pair) == 2 and 0 <= pair[0] <= pair[1] <= 10**5

    return (
        len(intervals) <= 10**4
        and interval(newInterval)
        and all(interval(i) for i in intervals)
        and all(a[1] < b[0] for a, b in itertools.pairwise(intervals))
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB.

    The answer is stored with the input, so a case that keeps most intervals holds fewer.
    """

    def calendar(count):
        # One interval in each block of the number line, with room to spare on both sides.
        block = 10**5 // count
        found = []
        for i in range(count):
            low, high = sorted(rng.sample(range(i * block + 1, (i + 1) * block - 1), 2))
            found.append([low, high])
        return found

    intervals = calendar(3500)
    # Into a gap in the middle: nothing merges.
    gap = 1750 * (10**5 // 3500)
    yield [intervals, [gap, gap]]
    # Over a stretch in the middle.
    yield [intervals, [intervals[1000][1], intervals[2500][0]]]
    # Over everything: all of them merge into one.
    yield [calendar(6000), [0, 10**5]]
