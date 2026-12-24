"""A still drawing: a walk that turns back at a word misses the longer one behind it."""

from visuals import column, still, table

words = ["car", "card"]
board = ["car", "otd"]


def found(stops):
    """The words that a walk over the board finds, when it `stops` at a word and when it goes on."""
    answer = []

    def explore(r, c, path):
        if not (0 <= r < 2 and 0 <= c < 3) or (r, c) in path:
            return
        path = [*path, (r, c)]
        text = "".join(board[r][c] for r, c in path)
        if not any(word.startswith(text) for word in words):
            return
        if text in words:
            answer.append((text, path))
            if stops:
                return
        for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            explore(nr, nc, path)

    for r in range(2):
        for c in range(3):
            explore(r, c, [])
    return dict(answer)


short, both = found(stops=True), found(stops=False)
assert list(short) == ["car"] and list(both) == words
missed = both["card"][-1]


def draw(**marks):
    return table([list(line) for line in board], rows=range(2), cols=range(3), **marks)


still(
    "The words are `car` and `card`. The walk has just found `car`.",
    column(
        draw(done=short["car"], bad=missed),
        title="It turns back",
        note="`d` is not tried: no `card`.",
    ),
    column(
        draw(done=both["card"]),
        title="It goes on",
        note="`d` may follow: `card` is found.",
    ),
)
