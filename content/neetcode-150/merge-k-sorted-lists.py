"""Merge K Sorted Lists: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[2, 6, 11], [1, 6], [3, 4, 20]]],
    [[]],
    [[[], [-4, 0], []]],
]

CASES = [
    [[[]]],
    [[[5]]],
    [[[-(10**4), 10**4], [-(10**4), 10**4]]],
    [[[1, 1, 1], [1, 1], [1]]],
    [[[7, 8, 9], [4, 5, 6], [1, 2, 3]]],
]

SKIP = {
    "openleetcode": "its mergeKLists takes and returns plain lists of values, not ListNode",
}


def valid(lists) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        len(lists) <= 10**4
        and sum(map(len, lists)) <= 10**4
        and all(
            len(values) <= 500
            and all(-(10**4) <= x <= 10**4 for x in values)
            and values == sorted(values)
            for values in lists
        )
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def value():
        return rng.randint(-(10**4), 10**4)

    # Thousands of one-node lists: merging one by one or scanning every head is O(n·k).
    yield [[[value()] for _ in range(5_000)]]
    # Few long lists.
    yield [[sorted(value() for _ in range(500)) for _ in range(12)]]
    # As many lists as allowed, nearly all of them empty.
    lists = [[] for _ in range(10**4)]
    for i in rng.sample(range(10**4), 2_000):
        lists[i] = [value()]
    yield [lists]
    # LeetCodeDataset has few inputs here, so add small random ones with many ties.
    for _ in range(8):
        yield [
            [
                sorted(rng.randint(-9, 9) for _ in range(rng.randint(0, 6)))
                for _ in range(rng.randint(1, 8))
            ]
        ]
