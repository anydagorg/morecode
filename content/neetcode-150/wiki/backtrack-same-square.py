"""A still drawing: without a mark, a path walks back onto a square it already uses."""

from visuals import column, still, table

letters = ["lex", "ser", "ont"]
word, first, second = "ses", (1, 0), (1, 1)


def spells(marking):
    board = [list(line) for line in letters]

    def explore(r, c, i):
        if i == len(word):
            return True
        if not (0 <= r < 3 and 0 <= c < 3) or board[r][c] != word[i]:
            return False
        if marking:
            board[r][c] = "#"
        found = any(explore(r + a, c + b, i + 1) for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1)))
        board[r][c] = word[i]
        return found

    return any(explore(r, c, 0) for r in range(3) for c in range(3))


assert spells(marking=False) and not spells(marking=True)
assert "".join(letters).count("s") == 1


def drawn(marked, **marks):
    cells = [list(line) for line in letters]
    if marked:
        cells[first[0]][first[1]] = "#"
    return table(cells, rows=range(3), cols=range(3), now=second, **marks)


still(
    "Is `ses` on this board? `s` and `e` are found, and the path looks for an `s` beside the `e`.",
    column(
        drawn(False, bad=first),
        title="No mark",
        note="It takes `s` twice and says yes.",
    ),
    column(
        drawn(True, open=first),
        title="Marked while in use",
        note="No other `s`, so it says no.",
    ),
)
