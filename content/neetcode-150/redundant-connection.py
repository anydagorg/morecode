"""Redundant Connection: the inputs of its cases (scripts/content/build_cases.py)."""

import random

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[1, 2], [2, 3], [1, 3]]],
    [[[1, 4], [2, 3], [3, 4], [2, 4], [4, 5]]],
    [[[3, 4], [1, 2], [2, 4], [1, 4], [1, 5]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[2, 3], [1, 3], [1, 2]]],
    # The loop closes early and other links follow it.
    [[[1, 2], [1, 3], [2, 3], [3, 4], [4, 5], [5, 6]]],
    [[[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]]],
]


def _small(seed):
    """A random tree on a few nodes plus one link, in a shuffled order."""
    rng = random.Random(seed)
    n = rng.randint(4, 12)
    tree = {tuple(sorted((i, rng.randrange(1, i)))) for i in range(2, n + 1)}
    spare = [
        (a, b)
        for a in range(1, n + 1)
        for b in range(a + 1, n + 1)
        if (a, b) not in tree
    ]
    links = sorted(tree) + [rng.choice(spare)]
    rng.shuffle(links)
    return [[list(e) for e in links]]


CASES += [_small(seed) for seed in range(15)]


def valid(edges) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    n = len(edges)
    if not 3 <= n <= 1000:
        return False
    if not all(len(e) == 2 and 1 <= e[0] < e[1] <= n for e in edges):
        return False
    if len({(a, b) for a, b in edges}) != n:
        return False
    # Connected: with n nodes and n links, that makes a tree plus one link.
    parent = list(range(n + 1))

    def find(node):
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = parent[node]
        return node

    groups = n
    for a, b in edges:
        x, y = find(a), find(b)
        if x != y:
            parent[x] = y
            groups -= 1
    return groups == 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 1000
    path = [[i, i + 1] for i in range(1, n)]
    # One loop through every node, closed by the last link.
    yield [path + [[1, n]]]
    yield [path[::-1] + [[1, n]]]
    # A star with the extra link between two leaves.
    yield [[[1, i] for i in range(2, n + 1)] + [[n - 1, n]]]
    for chain in (False, True):
        names = rng.sample(range(1, n + 1), n)
        tree = [
            (names[i], names[i - 1 if chain else rng.randrange(i)]) for i in range(1, n)
        ]
        used = {tuple(sorted(e)) for e in tree}
        extra = None
        while extra is None or extra in used:
            extra = tuple(sorted(rng.sample(names, 2)))
        links = sorted(used) + [extra]
        rng.shuffle(links)
        yield [[list(e) for e in links]]
