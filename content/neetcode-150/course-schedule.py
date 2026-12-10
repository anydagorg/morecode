"""Course Schedule: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [4, [[1, 0], [2, 0], [3, 1], [3, 2]]],
    [4, [[1, 0], [2, 1], [3, 2], [1, 3]]],
    [3, []],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, []],
    [1, [[0, 0]]],
    [2, [[1, 1]]],
    [2000, []],
    # A cycle that does not go through course 0, behind courses that are fine.
    [5, [[1, 0], [3, 2], [4, 3], [2, 4]]],
]


def valid(numCourses, prerequisites) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= numCourses <= 2000
        and len(prerequisites) <= 5000
        and all(
            len(p) == 2 and all(0 <= x < numCourses for x in p) for p in prerequisites
        )
        and len({tuple(p) for p in prerequisites}) == len(prerequisites)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 2000
    # One chain through every course, listed from its far end: the deepest search.
    chain = [[i, i + 1] for i in range(n - 1)]
    yield [n, chain]
    yield [n, chain + [[n - 1, 0]]]
    # Layers of two courses, each needing both of the layer before: the number of paths doubles
    # at every layer, so a search that forgets what it has checked never finishes.
    layers = [
        [a, b] for i in range(2, n, 2) for a in (i, i + 1) for b in (i - 2, i - 1)
    ]
    rng.shuffle(layers)
    yield [n, layers]
    # A random graph with no cycle, then the same with one pair that closes one.
    order = list(range(n))
    rng.shuffle(order)
    pairs = {(order[i], order[i - 1]) for i in range(1, n)}
    while len(pairs) < 4999:
        low, high = sorted(rng.sample(range(n), 2))
        pairs.add((order[high], order[low]))
    graph = [list(p) for p in sorted(pairs)]
    rng.shuffle(graph)
    yield [n, graph]
    yield [n, graph + [[order[0], order[-1]]]]
