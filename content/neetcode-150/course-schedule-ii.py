"""Course Schedule II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [3, [[0, 2], [1, 0]]],
    [4, [[2, 0], [2, 1], [3, 2]]],
    [2, [[0, 1], [1, 0]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, []],
    [2, []],
    [2, [[0, 1]]],
    # A cycle beside courses that can be taken.
    [5, [[1, 0], [2, 3], [3, 4], [4, 2]]],
    # Every ordered pair: the most prerequisites allowed.
    [4, [[a, b] for a in range(4) for b in range(4) if a != b]],
]


def valid(numCourses, prerequisites) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= numCourses <= 2000
        and len(prerequisites) <= numCourses * (numCourses - 1)
        and all(len(p) == 2 for p in prerequisites)
        and all(
            0 <= a < numCourses and 0 <= b < numCourses and a != b
            for a, b in prerequisites
        )
        and len({(a, b) for a, b in prerequisites}) == len(prerequisites)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 2000
    names = rng.sample(range(n), n)
    chain = [[names[i], names[i - 1]] for i in range(1, n)]
    rng.shuffle(chain)
    yield [n, chain]
    # The same chain closed into one cycle through every course.
    yield [n, chain + [[names[0], names[-1]]]]
    pairs = set()
    while len(pairs) < 4900:
        a, b = rng.sample(range(n), 2)
        pairs.add((max(a, b), min(a, b)))
    dag = [[names[a], names[b]] for a, b in sorted(pairs)]
    rng.shuffle(dag)
    yield [n, dag]
    # Acyclic pairs and a full chain in the same direction, then one pair backwards: a cycle.
    deep = [[names[i], names[i - 1]] for i in range(1, n)]
    yield [
        n,
        dag[:2000]
        + [p for p in deep if p not in dag[:2000]]
        + [[names[10], names[n - 10]]],
    ]
    yield [n, []]
