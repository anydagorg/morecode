"""Min Cost to Connect All Points: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[0, 0], [1, 3], [4, 1], [5, 5]]],
    [[[-2, -2], [2, 2], [2, -2]]],
    [[[7, 9]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0, 0], [0, 1]]],
    [[[-(10**6), -(10**6)], [10**6, 10**6]]],
    [[[-(10**6), -(10**6)], [-(10**6), 10**6], [10**6, -(10**6)], [10**6, 10**6]]],
    # A line, given out of order.
    [[[8, 0], [2, 0], [6, 0], [0, 0], [4, 0]]],
    # A square lattice: many edges tie.
    [[[x, y] for x in range(6) for y in range(6)]],
]


def valid(points) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(points) <= 1000
        and all(len(p) == 2 and all(-(10**6) <= v <= 10**6 for v in p) for p in points)
        and len({tuple(p) for p in points}) == len(points)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def scattered(count, low, high):
        seen = set()
        while len(seen) < count:
            seen.add((rng.randint(low, high), rng.randint(low, high)))
        points = [list(p) for p in sorted(seen)]
        rng.shuffle(points)
        return points

    yield [scattered(1000, -(10**6), 10**6)]
    yield [scattered(1000, -20, 20)]
    # Two far-apart clusters, so one long edge is forced.
    points = scattered(500, -(10**6), -(10**6) + 100) + scattered(
        500, 10**6 - 100, 10**6
    )
    rng.shuffle(points)
    yield [points]
