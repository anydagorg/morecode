"""Rotting Oranges: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[2, 1, 0], [1, 1, 0], [0, 1, 1]]],
    [[[2, 0, 1]]],
    [[[0, 2, 0]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0]]],
    [[[1]]],
    [[[2]]],
    [[[1, 1], [1, 1]]],
    [[[2, 2], [2, 2]]],
    [[[2, 1, 1, 1, 1, 1, 1, 1, 1, 2]]],
]


def valid(grid) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(grid) <= 10
        and 1 <= len(grid[0]) <= 10
        and all(len(row) == len(grid[0]) for row in grid)
        and all(x in (0, 1, 2) for row in grid for x in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 10
    one_corner = [[1] * n for _ in range(n)]
    one_corner[0][0] = 2
    yield [one_corner]
    # A winding path: the longest wait.
    path = [
        [1 if r % 2 == 0 or c == (n - 1 if r % 4 == 1 else 0) else 0 for c in range(n)]
        for r in range(n)
    ]
    path[0][0] = 2
    yield [path]
    yield [[[rng.choices([0, 1, 2], [1, 8, 1])[0] for _ in range(n)] for _ in range(n)]]
