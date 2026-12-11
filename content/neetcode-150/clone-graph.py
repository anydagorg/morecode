"""Clone Graph: the inputs of its cases (scripts/content/build_cases.py). No source has any, so
they are all here.
"""

import random


def graph(n, edges):
    """The adjacency list of the undirected graph of `n` nodes and `edges`, neighbours sorted."""
    neighbors = [set() for _ in range(n)]
    for a, b in edges:
        neighbors[a - 1].add(b)
        neighbors[b - 1].add(a)
    return [sorted(found) for found in neighbors]


def path(n):
    return [(i, i + 1) for i in range(1, n)]


def complete(n):
    return [(a, b) for a in range(1, n + 1) for b in range(a + 1, n + 1)]


def connected(rng, n, extra):
    """A random tree over the `n` nodes, and `extra` more edges."""
    edges = [(rng.randint(1, node - 1), node) for node in range(2, n + 1)]
    edges += [tuple(rng.sample(range(1, n + 1), 2)) for _ in range(extra)]
    return graph(n, edges)


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[2, 3], [1, 4], [1, 4], [2, 3]]],
    [[[]]],
    [[]],
]


def _shapes():
    """Inputs of our own: the usual shapes, neighbours out of order, and random graphs."""
    yield [graph(2, path(2))]
    yield [graph(3, path(3))]
    yield [graph(3, complete(3))]
    yield [graph(5, path(5))]
    yield [graph(6, [(1, i) for i in range(2, 7)])]
    yield [graph(6, path(6) + [(6, 1)])]
    yield [graph(7, complete(7))]
    # Node 1 is a leaf at the end, and neighbours are listed backwards.
    yield [[[4], [3], [4, 2], [3, 1]]]
    yield [[[3, 2], [3, 1], [2, 1]]]
    rng = random.Random("morecode:clone:small")
    for n, extra in ((4, 1), (5, 3), (8, 2), (8, 10), (12, 6), (16, 20), (25, 10), (40, 40)):
        yield [connected(rng, n, extra)]


CASES = list(_shapes())


def valid(node) -> bool:
    """The constraints of problem.md. The graph is its adjacency list."""
    n = len(node)
    if n > 100:
        return False
    for value, neighbors in enumerate(node, 1):
        if len(set(neighbors)) != len(neighbors) or value in neighbors:
            return False
        if any(not 1 <= other <= n or value not in node[other - 1] for other in neighbors):
            return False
    reached, frontier = {1}, [1]
    while node and frontier:
        for other in node[frontier.pop() - 1]:
            if other not in reached:
                reached.add(other)
                frontier.append(other)
    return not node or len(reached) == n


def large(rng):
    """All 100 nodes: a path (the deepest), every edge (the most), a star, and random graphs."""
    yield [graph(100, path(100))]
    yield [graph(100, complete(100))]
    yield [graph(100, [(1, i) for i in range(2, 101)])]
    yield [connected(rng, 100, 200)]
    yield [connected(rng, 100, 1500)]


def expected(args, returned, after):
    """The graph itself, as check.py's expected() derives it."""
    return args[0]


# A second solution of our own: every node first, then every list of neighbours.
ALTERNATIVE = """
class Solution:
    def cloneGraph(self, node):
        if node is None:
            return None
        seen = {node.val: node}
        stack = [node]
        while stack:
            for other in stack.pop().neighbors:
                if other.val not in seen:
                    seen[other.val] = other
                    stack.append(other)
        copies = {value: Node(value) for value in seen}
        for value, original in seen.items():
            copies[value].neighbors = [copies[n.val] for n in reversed(original.neighbors)]
        return copies[node.val]
"""
