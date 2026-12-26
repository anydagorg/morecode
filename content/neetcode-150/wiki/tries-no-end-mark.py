"""A still drawing: without a mark at the end of a word, a prefix passes for one."""

from visuals import Drawing, column, still

words, asked = ["car", "cat"], "ca"
places = {"": (0.5, 0), "c": (0.5, 1), "ca": (0.5, 2), "car": (0, 3), "cat": (1, 3)}
assert set(places) == {word[:n] for word in words for n in range(len(word) + 1)}
assert asked in places and asked not in words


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

still(
    f"Only `car` and `cat` were added. Is `{asked}` a word?",
    column(
        trie.draw(bad=asked),
        title="No mark: yes, wrongly",
        note="`ca` has a node, so it passes.",
    ),
    column(
        trie.draw(now=asked, done=words),
        title="With a mark: no",
        note="Only `r` and `t` end a word.",
    ),
)
