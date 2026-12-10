"""Valid Sudoku: the inputs of its cases (scripts/content/build_cases.py)."""


def board(*filled):
    """A blank board with the (row, column, digit) cells filled in."""
    grid = [["."] * 9 for _ in range(9)]
    for r, c, digit in filled:
        grid[r][c] = str(digit)
    return grid


def solved():
    """A complete, correct grid."""
    return [[str((r * 3 + r // 3 + c) % 9 + 1) for c in range(9)] for r in range(9)]


def changed(grid, r, c, digit):
    grid[r][c] = str(digit)
    return grid


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [
        [
            list(row)
            for row in (
                "1...5...9",
                ".5...91..",
                "..91...5.",
                ".3.......",
                "....8....",
                ".......4.",
                "7........",
                "...6.....",
                ".....2...",
            )
        ]
    ],
    [board((0, 0, 4), (6, 0, 4))],
    [board((3, 3, 7), (5, 5, 7))],
]

# Inputs of our own: the edges no source covers, and each rule broken on its own.
CASES = [
    [board()],
    [solved()],
    [board((8, 8, 9))],
    # The same row, different boxes.
    [board((4, 0, 6), (4, 8, 6))],
    # The same column, different boxes.
    [board((0, 8, 2), (8, 8, 2))],
    # The same box only.
    [board((6, 6, 3), (8, 7, 3))],
    # A full grid whose only mistake is in the last cell.
    [changed(solved(), 8, 8, solved()[8][7])],
    # Nine equal digits that break no rule.
    [board(*((r, (r * 3 + r // 3) % 9, 5) for r in range(9)))],
    # Every row and column is a permutation, but the boxes are not.
    [[[str((r + c) % 9 + 1) for c in range(9)] for r in range(9)]],
]


def valid(board) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    cells = set("123456789.")
    return len(board) == 9 and all(
        len(row) == 9 and all(cell in cells for cell in row) for row in board
    )


def large(rng):
    """The board has one size: full and nearly full grids, correct or with one wrong cell."""
    for i in range(6):
        digits = rng.sample("123456789", 9)
        grid = [[digits[int(cell) - 1] for cell in row] for row in solved()]
        if i % 3:
            for _ in range(rng.randrange(1, 40)):
                grid[rng.randrange(9)][rng.randrange(9)] = "."
        if i >= 3:
            r, c = rng.randrange(6, 9), rng.randrange(6, 9)
            grid[r][c] = rng.choice([d for d in digits if d != grid[r][c]])
        yield [grid]
