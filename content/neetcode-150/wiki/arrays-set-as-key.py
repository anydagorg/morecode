"""A still drawing: a set of the letters forgets how many there are, so other words get the same key."""

from visuals import column, row, still

words = ["to", "too", "toot", "otto"]
as_set = ["".join(sorted(set(word))) for word in words]
as_sorted = ["".join(sorted(word)) for word in words]
assert set(as_set) == {"ot"}, "one group of four"
assert as_sorted == ["ot", "oot", "oott", "oott"], "only the last two belong together"

still(
    "Only `toot` and `otto` have the same letters, as many times each.",
    column(
        row(as_set, "key", "word", names=words, bad=range(len(words))),
        title="A set of the letters",
        note="It forgets how many there are.",
    ),
    column(
        row(as_sorted, "key", "word", names=words, done=[2, 3]),
        title="The letters sorted",
        note="Two equal keys: the right group.",
    ),
)
