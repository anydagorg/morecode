"""A still drawing: letters taken back from the answer, but not from the set of those in use."""

from visuals import column, row, still

items = "abc"


def stepped_back(undo_used):
    """`chosen` and `used` when `abc` is found and the second place is free again; and all it finds."""
    found, chosen, used, seen = [], [], set(), []

    def explore():
        if len(chosen) == len(items):
            found.append("".join(chosen))
            return
        for x in items:
            if x in used:
                continue
            chosen.append(x)
            used.add(x)
            explore()
            chosen.pop()
            if undo_used:
                used.remove(x)
            if chosen == ["a"] and not seen:
                seen.append((chosen.copy(), used.copy()))

    explore()
    return *seen[0], found


def drawn(chosen, used, mark):
    places = [*chosen, *[None] * (len(items) - len(chosen))]
    state = ["used" if x in used else "free" for x in items]
    return (
        row(places, top="chosen", below="place", names=[1, 2, 3]),
        row(state, top="state", below="letter", names=items, **{mark: [1, 2]}),
    )


chosen, used, found = stepped_back(undo_used=False)
assert (chosen, used, found) == (["a"], set("abc"), ["abc"])
wrong = drawn(chosen, used, "bad")
chosen, used, found = stepped_back(undo_used=True)
assert (chosen, used, len(found)) == (["a"], {"a"}, 6)
good = drawn(chosen, used, "done")

still(
    "`abc` is found. Then `c` and `b` are taken back, to put another letter second.",
    column(*wrong, title="Only chosen is undone", note="Stuck: `abc` stays the only order."),
    column(*good, title="Both are undone", note="`c` can come second."),
)
