"""Number of Islands: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[["1", "0", "1"], ["0", "1", "0"], ["1", "0", "1"]]],
    [[["1", "1", "1"], ["1", "0", "1"], ["1", "1", "1"]]],
    [[["0", "0", "0", "0"]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[["0"]]],
    [[["1"]]],
    [[["1", "0", "1", "1", "0", "1"]]],
    [[["1"], ["0"], ["1"], ["1"]]],
    # A U shape: its two arms join only at the bottom.
    [[["1", "0", "1"], ["1", "0", "1"], ["1", "1", "1"]]],
]

SKIP = {
    "neetcode": "the file does not compile: IndentationError in its extra SolutionBFS class",
}


def valid(grid) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(grid) <= 300
        and 1 <= len(grid[0]) <= 300
        and all(len(row) == len(grid[0]) for row in grid)
        and all(cell in ("0", "1") for row in grid for cell in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 150
    # One island that fills the grid: the deepest possible search.
    yield [[["1"] * n for _ in range(n)]]
    # A checkerboard: as many islands as possible.
    yield [[["1" if (r + c) % 2 == 0 else "0" for c in range(n)] for r in range(n)]]
    # One long winding island.
    snake = [["1"] * n if r % 2 == 0 else ["0"] * n for r in range(n)]
    for r in range(1, n, 2):
        snake[r][n - 1 if r % 4 == 1 else 0] = "1"
    yield [snake]
    yield [[["1" if rng.random() < 0.55 else "0" for _ in range(n)] for _ in range(n)]]
