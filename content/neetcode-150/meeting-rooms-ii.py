"""Meeting Rooms II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[9, 11], [10, 12], [11, 13], [12, 14]]],
    [[[1, 8], [2, 7], [3, 6], [9, 10]]],
    [[[4, 5]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0, 1000000]]],
    [[[0, 1], [999999, 1000000]]],
    [[[3, 4], [3, 4], [3, 4]]],
    [[[5, 6], [1, 5], [6, 9]]],
    # A long meeting beside a run of short ones: it overlaps many, but only one at a time.
    [[[0, 10], [1, 2], [2, 3], [3, 4], [4, 5]]],
]

SKIP = {
    "neetcode": "the file is a bare method with no Solution class, so it cannot be run",
}

ALTERNATIVE = """
class Solution:
    def minMeetingRooms(self, intervals):
        rooms = []
        for start, end in sorted(intervals):
            if rooms and rooms[0] <= start:
                heapq.heapreplace(rooms, end)
            else:
                heapq.heappush(rooms, end)
        return len(rooms)
"""


def valid(intervals) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(intervals) <= 10**4 and all(
        len(i) == 2 and 0 <= i[0] < i[1] <= 10**6 for i in intervals
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 6000
    # Every meeting runs at once.
    nested = [[i, 10**6 - i] for i in range(n)]
    rng.shuffle(nested)
    yield [nested]
    # Back to back and shuffled: one room is enough.
    chain = [[i * 150, (i + 1) * 150] for i in range(n)]
    rng.shuffle(chain)
    yield [chain]
    mixed = []
    for _ in range(n):
        length = rng.randint(1, 20000)
        start = rng.randint(0, 10**6 - length)
        mixed.append([start, start + length])
    yield [mixed]
