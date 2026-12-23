"""A still drawing: two words walked one by one, and together."""

from visuals import Drawing, column, still, table

board = ["car", "ote", "wsn"]
paths = {"cat": [(0, 0), (0, 1), (1, 1)], "car": [(0, 0), (0, 1), (0, 2)]}
shared = "ca"
for word, path in paths.items():
    assert "".join(board[r][c] for r, c in path) == word and word.startswith(shared)
assert paths["cat"][:2] == paths["car"][:2]

places = {"": (0.5, 0), "c": (0.5, 1), "ca": (0.5, 2), "car": (0, 3), "cat": (1, 3)}
assert set(places) == {word[:n] for word in paths for n in range(len(word) + 1)}


def name(prefix):
    return prefix or "root"


trie = Drawing(
    [
        {"id": name(prefix), "text": prefix[-1:] or "•", "x": x, "y": y}
        for prefix, (x, y) in places.items()
    ],
    [(name(prefix[:-1]), prefix) for prefix in places if prefix],
    directed=False,
)


def walk(*words):
    """The squares that these words share wait, and the last one of each is an answer."""
    return table(
        [list(line) for line in board],
        rows=range(3),
        cols=range(3),
        open=[at for word in words for at in paths[word][:-1]],
        done=[paths[word][-1] for word in words],
    )


still(
    "Looking for `cat` and `car`. They begin alike, so one walk can look for both.",
    column(
        walk("cat"),
        walk("car"),
        title="A walk for each word",
        note="`c` and `a` are walked twice.",
    ),
    column(
        walk("cat", "car"),
        trie.draw(open=["c", "ca"], done=list(paths)),
        title="One walk with a trie",
        note="`c` and `a` once, then `r` or `t`.",
    ),
)
