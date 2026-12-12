"""A still drawing: what a search looks at when one letter may be any."""

from visuals import Drawing, column, still

words, pattern = ["cat", "cab", "cot", "cup"], "c.t"
places = {
    "": (1.5, 0),
    "c": (1.5, 1),
    "ca": (0.5, 2),
    "co": (2, 2),
    "cu": (3, 2),
    "cat": (0, 3),
    "cab": (1, 3),
    "cot": (2, 3),
    "cup": (3, 3),
}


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

entered, reached = [], [""]
for wanted in pattern:
    reached = [
        prefix
        for prefix in places
        if prefix and prefix[:-1] in reached and wanted in (prefix[-1], ".")
    ]
    entered += reached
found = [word for word in words if word in reached]
assert found == ["cat", "cot"] and "cu" in entered
still(
    "Looking for `c.t`, where the dot is any letter. The dot goes down to every letter under `c`, in "
    "blue. After it only a `t` will do: two words, in green. No search starts again from the root.",
    column(
        trie.draw(
            open=[*entered, *((name(p[:-1]), p) for p in entered)],
            done=[*found, *((p[:-1], p) for p in found)],
        )
    ),
)
