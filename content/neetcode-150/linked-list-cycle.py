"""Linked List Cycle: the inputs of its cases (scripts/content/build_cases.py).

LeetCodeDataset's tests build their lists without `pos`, so none of them has a loop; the loops are
the cases here.
"""


def looped(values, pos):
    return {"values": values, "pos": pos}


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [looped([5, 8, 2, 7], 1)],
    [looped([4, 9], 0)],
    [[6, 1, 3]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[]],
    [[1]],
    [looped([1], 0)],
    [[1, 2]],
    [looped([1, 2], 1)],
    # The loop is the whole list, or only the tail's link to itself.
    [looped([1, 2, 3, 4, 5], 0)],
    [looped([1, 2, 3, 4, 5], 4)],
    # Values repeat without a loop, and with one.
    [[7, 7, 7, 7]],
    [looped([7, 7, 7, 7], 2)],
    [looped([-100000, 100000, -100000], 1)],
    # An odd and an even loop after a long way in.
    [looped(list(range(20)), 13)],
    [looped(list(range(20)), 12)],
    [list(range(21))],
]


def valid(head) -> bool:
    """The constraints of problem.md. A list with a loop is {"values": [...], "pos": p}."""
    values = head["values"] if isinstance(head, dict) else head
    return len(values) <= 10**4 and all(-(10**5) <= v <= 10**5 for v in values)


def large(rng):
    """The longest lists that stay under 128 KiB a case: no loop, and loops of three sizes."""
    values = [rng.randint(-(10**5), 10**5) for _ in range(10**4)]
    yield [values]
    yield [looped(values[::-1], 0)]
    yield [looped(sorted(values), 9999)]
    yield [looped([v // 2 for v in values], 5000)]
    # Every value the same: only the nodes themselves tell a loop from none.
    yield [[1] * 10**4]
