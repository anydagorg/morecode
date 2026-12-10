"""Number of Connected Components: the inputs of its cases (scripts/content/build_cases.py)."""

import itertools

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [6, [[0, 3], [4, 1], [3, 5]]],
    [4, [[2, 0], [0, 3], [3, 1], [1, 2]]],
    [3, []],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, []],
    [2, [[1, 0]]],
    [2000, []],
    # Every pair joined, and one node apart.
    [7, [[a, b] for a in range(6) for b in range(a + 1, 6)]],
    # Two chains that are joined by the last edge.
    [6, [[0, 1], [1, 2], [3, 4], [4, 5], [5, 2]]],
]


def valid(n, edges) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= n <= 2000
        and len(edges) <= 5000
        and all(
            len(e) == 2 and e[0] != e[1] and all(0 <= x < n for x in e) for e in edges
        )
        and len({frozenset(e) for e in edges}) == len(edges)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 2000
    # One chain through every node, from the far end: the deepest search.
    yield [n, [[i + 1, i] for i in range(n - 2, -1, -1)]]
    # Many components of different sizes, at random labels, with as many edges as allowed.
    labels = list(range(n))
    rng.shuffle(labels)
    groups, start = [], 0
    while start < n:
        size = rng.randint(1, 120)
        groups.append(labels[start : start + size])
        start += size
    edges = {frozenset(pair) for g in groups for pair in itertools.pairwise(g)}
    wide = [g for g in groups if len(g) > 3]
    while len(edges) < 5000:
        edges.add(frozenset(rng.sample(rng.choice(wide), 2)))
    listed = [rng.sample(sorted(e), 2) for e in sorted(edges, key=sorted)]
    rng.shuffle(listed)
    yield [n, listed]
