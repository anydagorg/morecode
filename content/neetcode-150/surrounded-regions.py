"""Surrounded Regions: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [
        [
            ["X", "X", "X", "X"],
            ["X", "O", "O", "X"],
            ["X", "X", "X", "O"],
            ["X", "O", "X", "X"],
        ]
    ],
    [[["X", "O", "X"], ["X", "O", "X"], ["X", "X", "X"]]],
    [[["O"]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[["X"]]],
    [[["O", "O", "O", "O"]]],
    [[["O"], ["X"], ["O"]]],
    [[["X", "X", "X"], ["X", "O", "X"], ["X", "X", "X"]]],
    [[["O", "O", "O"], ["O", "O", "O"], ["O", "O", "O"]]],
]


def valid(board) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(board) <= 200
        and 1 <= len(board[0]) <= 200
        and all(len(row) == len(board[0]) for row in board)
        and all(x in ("X", "O") for row in board for x in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # A case holds the board twice, five bytes a cell: about 12,000 cells fit.
    n = 110
    yield [[["O"] * n for _ in range(n)]]
    # Everything but the edge is one enclosed region.
    yield [
        [
            ["X" if r in (0, n - 1) or c in (0, n - 1) else "O" for c in range(n)]
            for r in range(n)
        ]
    ]

    def snake(r, c):
        return r % 2 == 1 or c == (n - 2 if r % 4 == 2 else 1)

    # One long winding region, enclosed, and the same one opened to the edge at its start.
    closed = [
        [
            "O" if 0 < r < n - 1 and 0 < c < n - 1 and snake(r, c) else "X"
            for c in range(n)
        ]
        for r in range(n)
    ]
    yield [closed]
    opened = [row[:] for row in closed]
    opened[0][1] = "O"
    yield [opened]
    yield [
        [["O" if rng.random() < 0.6 else "X" for _ in range(200)] for _ in range(60)]
    ]
