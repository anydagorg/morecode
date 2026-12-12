"""Max Area of Island: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[1, 1, 0, 0], [0, 1, 0, 1], [0, 0, 1, 1], [1, 0, 1, 0]]],
    [[[1, 0], [0, 1]]],
    [[[0, 0, 0]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0]]],
    [[[1]]],
    [[[1, 1, 1, 1, 1, 1]]],
    [[[1], [1], [0], [1]]],
]


def valid(grid) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(grid) <= 50
        and 1 <= len(grid[0]) <= 50
        and all(len(row) == len(grid[0]) for row in grid)
        and all(x in (0, 1) for row in grid for x in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 50
    # One island filling the map: the deepest search.
    yield [[[1] * n for _ in range(n)]]
    # One long winding island.
    yield [
        [
            [
                1 if r % 2 == 0 or c == (n - 1 if r % 4 == 1 else 0) else 0
                for c in range(n)
            ]
            for r in range(n)
        ]
    ]
    # A chequerboard: 1,250 islands of one square.
    yield [[[(r + c) % 2 for c in range(n)] for r in range(n)]]
    yield [[[int(rng.random() < 0.6) for _ in range(n)] for _ in range(n)]]
