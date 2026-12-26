"""An inverted index of three documents."""

from visuals import at, column, records, scene, still

DOCS = {1: "red running shoes", 2: "blue shoes", 3: "red hat"}
index = {}
for doc, text in DOCS.items():
    for position, word in enumerate(text.split(), 1):
        index.setdefault(word, []).append((doc, position))
words = sorted(index)
wanted = "shoes"
hits = [doc for doc, _ in index[wanted]]
assert hits == [1, 2]

s = scene(wide=(320, 216))
Y = {word: 20 + i * 44 for i, word in enumerate(words)}
D = {doc: 36 + i * 72 for i, doc in enumerate(DOCS)}
for word, y in Y.items():
    s.part(word, "none", (34, y), name=word)
for doc, text in DOCS.items():
    s.part(f"d{doc}", "file", at(170, D[doc], 0.8, beside=True), name=f"doc {doc}", note=text)
wires = []
for word, places in index.items():
    for doc, _ in places:
        id = f"{word}{doc}"
        s.wire(id, word, f"d{doc}", points=[(68, Y[word]), (146, D[doc] + (words.index(word) - 2) * 5)])
        if word == wanted:
            wires.append(id)
still(
    "A search for `shoes` reads one line of the index, and no document at all.",
    column(
        s.draw(now=[wanted, *wires, *(f"d{doc}" for doc in hits)]),
        title="From a word to its documents",
    ),
    column(
        records(
            ["word", "document : position"],
            [[word, ", ".join(f"{doc}:{position}" for doc, position in index[word])] for word in words],
            now=words.index(wanted),
        ),
        title="What the index stores",
        note="`1:3` is the third word of doc 1.".replace("`", ""),
    ),
)
