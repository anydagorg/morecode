"""A still drawing: the same words as a list and as a tree that writes each beginning once."""

from visuals import Drawing, column, still, table

words = ["car", "card", "cat", "dog"]
places = {
    "": (1.5, 0),
    "c": (0.5, 1),
    "ca": (0.5, 2),
    "car": (0, 3),
    "card": (0, 4),
    "cat": (1, 3),
    "d": (2.5, 1),
    "do": (2.5, 2),
    "dog": (2.5, 3),
}
assert set(places) == {word[:n] for word in words for n in range(len(word) + 1)}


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

repeats = [
    (i, j)
    for i, word in enumerate(words)
    for j in range(len(word))
    if any(other.startswith(word[: j + 1]) for other in words[:i])
]
letters, nodes = sum(map(len, words)), len(places) - 1
assert letters - len(repeats) == nodes
still(
    f"The same four words twice. The marked letters repeat a beginning that an earlier word has: the "
    f"tree writes it once, so it needs {nodes} letters and not {letters}. A green letter ends a word.",
    column(
        table(
            [[*word, *[None] * (4 - len(word))] for word in words],
            rows=[1, 2, 3, 4],
            cols=[1, 2, 3, 4],
            open=repeats,
        ),
        title="A list",
    ),
    column(trie.draw(done=words), title="A trie"),
)
