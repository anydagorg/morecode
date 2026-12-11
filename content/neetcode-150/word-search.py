"""Word Search: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[["m", "a", "z"], ["x", "p", "e"]], "maze"],
    [[["p", "y", "x"], ["o", "t", "h"], ["n", "q", "k"]], "python"],
    [[["g", "o"]], "gog"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[["a"]], "a"],
    [[["a"]], "A"],
    [[["a"]], "aa"],
    [[["a"] * 6 for _ in range(6)], "a" * 15],
]


def valid(board, word) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    letters = set(string.ascii_letters)
    return (
        1 <= len(board) <= 6
        and 1 <= len(board[0]) <= 6
        and all(len(row) == len(board[0]) for row in board)
        and all(cell in letters for row in board for cell in row)
        and 1 <= len(word) <= 15
        and set(word) <= letters
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Two b's in opposite corners: the counts allow the word, but no path spells it, so every
    # long run of a's has to be tried.
    board = [["a"] * 6 for _ in range(6)]
    board[0][0] = board[5][5] = "b"
    yield [board, "a" * 10 + "bb" + "a"]
    # A word of 15 letters that winds back and forth through the whole top of the grid.
    letters = [rng.choice("ABC") for _ in range(36)]
    board = [letters[i : i + 6] for i in range(0, 36, 6)]
    snake = [
        board[r][c]
        for r in range(6)
        for c in (range(6) if r % 2 == 0 else range(5, -1, -1))
    ]
    yield [board, "".join(snake[:15])]
    yield [board, "".join(snake[:14]) + "D"]
