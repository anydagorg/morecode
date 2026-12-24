"""A still drawing: sorting takes the order away, so words with the same letters get the same key."""

from visuals import array, column, still

words = ["pot", "top", "arm"]
keys = ["".join(sorted(word)) for word in words]
assert keys[0] == keys[1] != keys[2] and len(set(words)) == 3
assert len({len(word) for word in words}) == 1, "the length would put all of them together"

same = [i for i, key in enumerate(keys) if key == keys[0]]


def draw(word, i):
    return array(word, done=range(len(word)) if i in same else None)


still(
    "The letters of `pot` and `top` differ only in their order, and sorting takes that away.",
    column(*(array(word) for word in words), title="Three words", note="No two are equal."),
    column(
        *(draw(key, i) for i, key in enumerate(keys)),
        title="Their keys: the letters sorted",
        note=f"The first two are equal: `{keys[0]}`.",
    ),
)
