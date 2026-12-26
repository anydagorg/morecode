"""A still drawing: the letters that a search looks at in a list of words, and in a trie."""

from visuals import Drawing, column, still, table

words, wanted = ["car", "card", "cat", "do"], "do"
places = {
    "": (1.5, 0),
    "c": (0.5, 1),
    "ca": (0.5, 2),
    "car": (0, 3),
    "card": (0, 4),
    "cat": (1, 3),
    "d": (2.5, 1),
    "do": (2.5, 2),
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

# A word of the list is read up to the first letter that differs.
looked = []
for i, word in enumerate(words):
    for j, letter in enumerate(wanted):
        looked.append((i, j))
        if word[j] != letter:
            break
steps = [wanted[:n] for n in range(1, len(wanted) + 1)]
assert len(looked) == 5 and len(steps) == 2
assert sum(not word.startswith("d") for word in words) == 3

still(
    f"Looking for `{wanted}`. The marked letters are the ones you look at.",
    column(
        table(
            [[*word, *[None] * (4 - len(word))] for word in words],
            rows=[1, 2, 3, 4],
            cols=[1, 2, 3, 4],
            now=looked,
        ),
        title="A list: every word",
        note="More words, more to look at.",
    ),
    column(
        trie.draw(now=steps),
        title="A trie: one path",
        note="`d` leaves out three words at once.",
    ),
)
