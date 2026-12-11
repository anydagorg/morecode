"""Graph Valid Tree: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [6, [[2, 0], [2, 1], [2, 3], [3, 4], [3, 5]]],
    [4, [[0, 1], [1, 2], [2, 0]]],
    [4, [[0, 1], [2, 3]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, []],
    [2, []],
    [2, [[1, 0]]],
    [3, [[0, 1], [1, 2], [2, 0]]],
    # Node 0 is the one left out.
    [4, [[1, 2], [2, 3], [3, 1]]],
]

SKIP = {
    "neetcode": "the file does not compile: IndentationError after its second class definition (line 37)",
}

ALTERNATIVE = """
class Solution:
    def validTree(self, n, edges):
        group = {i: {i} for i in range(n)}
        for a, b in edges:
            if group[a] is group[b]:
                return False
            small, big = sorted((group[a], group[b]), key=len)
            big |= small
            for node in small:
                group[node] = big
        return len(group[0]) == n
"""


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
    # A path through every node: the deepest search.
    yield [n, [[i + 1, i] for i in range(n - 2, -1, -1)]]
    labels = list(range(n))
    rng.shuffle(labels)
    tree = [[labels[rng.randrange(i)], labels[i]] for i in range(1, n)]
    rng.shuffle(tree)
    yield [n, tree]
    # The right number of edges, but one part has a cycle and another is cut off.
    path = [[labels[i], labels[i + 1]] for i in range(n - 2)]
    yield [n, path + [[labels[0], labels[n - 2]]]]
    # One edge too many.
    yield [
        n,
        tree
        + [next([a, b] for a, b in path if [a, b] not in tree and [b, a] not in tree)],
    ]
