"""Meeting Rooms: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[9, 12], [13, 15], [12, 13]]],
    [[[14, 18], [8, 10], [17, 19]]],
    [[]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0, 1]]],
    [[[0, 1000000]]],
    [[[3, 4], [3, 4]]],
    [[[1, 10], [2, 3]]],
    [[[5, 6], [1, 5]]],
    # The two that clash are not neighbours in the list.
    [[[1, 5], [20, 30], [8, 9], [4, 6]]],
]


def valid(intervals) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return len(intervals) <= 10**4 and all(
        len(i) == 2 and 0 <= i[0] < i[1] <= 10**6 for i in intervals
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 6000
    # Back to back and shuffled: every pair has to be ruled out.
    chain = [[i * 150, (i + 1) * 150] for i in range(n)]
    rng.shuffle(chain)
    yield [chain]
    # The only clash is between the two latest meetings, listed last.
    late = sorted(chain)
    late[-2] = [late[-2][0], late[-2][1] + 1]
    head = late[:-2]
    rng.shuffle(head)
    yield [head + late[-2:]]
