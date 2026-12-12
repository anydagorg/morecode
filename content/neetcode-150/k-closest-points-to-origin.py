"""K Closest Points to Origin: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[3, 4], [1, -2], [-6, 0]], 1],
    [[[5, 5], [-1, 0], [2, 2], [0, -4]], 2],
    [[[7, -3], [0, 0]], 2],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0, 0]], 1],
    [[[10000, -10000]], 1],
    [[[10000, 10000], [10000, 9999]], 1],
    # Equal distances are fine when both are chosen.
    [[[1, 0], [0, 1], [-1, 0], [2, 2]], 3],
    [[[4, 4], [4, 4], [9, 9]], 2],
    # Swapping x and y gives another point.
    [[[1, 5], [6, 2]], 1],
]


def valid(points, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not 1 <= k <= len(points) <= 10**4:
        return False
    if not all(len(p) == 2 and all(-(10**4) <= c <= 10**4 for c in p) for p in points):
        return False
    distances = sorted(x * x + y * y for x, y in points)
    return k == len(points) or distances[k - 1] < distances[k]


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def points(count):
        return [
            [rng.randint(-10_000, 10_000), rng.randint(-10_000, 10_000)]
            for _ in range(count)
        ]

    # The answer is in the file too, so the points and k share the 128 KiB.
    yield [points(6_000), 1]
    yield [points(5_000), 100]
    yield [points(3_500), 3_000]
    # Farthest first: every later point replaces one of the best so far.
    yield [sorted(points(5_000), key=lambda p: -(p[0] ** 2 + p[1] ** 2)), 500]
