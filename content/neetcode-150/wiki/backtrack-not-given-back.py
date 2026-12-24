"""A still drawing: the board after a first try failed, with its marks left on and taken off."""

from visuals import column, still, table

letters = ["lex", "ser", "ont"]
word = "eels"


def search(give_back):
    """The board once the first start has failed, and the path that is found after it."""
    board, path, after = [list(line) for line in letters], [], []

    def explore(r, c, i):
        if not (0 <= r < 3 and 0 <= c < 3) or board[r][c] != word[i]:
            return False
        board[r][c] = "#"
        path.append((r, c))
        if i == len(word) - 1:
            return True
        for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            if explore(nr, nc, i + 1):
                return True
        path.pop()
        if give_back:
            board[r][c] = word[i]
        return False

    for r in range(3):
        for c in range(3):
            if explore(r, c, 0):
                return after, path
            if letters[r][c] == word[0] and not after:
                after = [line.copy() for line in board]
    return after, None


wrong, missed = search(give_back=False)
good, path = search(give_back=True)
left_on = [(r, c) for r in range(3) for c in range(3) if wrong[r][c] == "#"]
assert missed is None and left_on == [(0, 1), (1, 1)]
assert good == [list(line) for line in letters]
assert path == [(1, 1), (0, 1), (0, 0), (1, 0)]

still(
    "The first try for `eels` went from the upper `e` to the lower one, and failed.",
    column(
        table(wrong, rows=range(3), cols=range(3), bad=left_on),
        title="The marks stay",
        note="No `e` is left: the word is missed.",
    ),
    column(
        table(good, rows=range(3), cols=range(3), done=path),
        title="The squares are given back",
        note="From the lower `e`, the word is found.",
    ),
)
