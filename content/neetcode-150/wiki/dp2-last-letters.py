"""A still drawing: once the last letters are dealt with, a cell that is filled is left."""

from functools import cache

from visuals import array, column, still

a, b = "lane", "plan"


@cache
def edits(x, y):
    if not x or not y:
        return len(x) + len(y)
    if x[-1] == y[-1]:
        return edits(x[:-1], y[:-1])
    return 1 + min(edits(x[:-1], y[:-1]), edits(x[:-1], y), edits(x, y[:-1]))


both, above, left = edits(a[:-1], b[:-1]), edits(a[:-1], b), edits(a, b[:-1])
assert (both, above, left) == (2, 1, 3)
assert edits(a, b) == above + 1 == 2

still(
    "Only the last letters are new. The framed beginnings are a cell you have filled.",
    column(
        array(a, (0, 2), now=3),
        array(b, (0, 2), now=3),
        title="Use both up",
        note=f"Change `e` to `n`: {both} + 1 = {both + 1} edits.",
    ),
    column(
        array(a, (0, 2), now=3),
        array(b, (0, 3)),
        title="Leave one out",
        note=f"Remove `e`: {above} + 1 = {above + 1} edits.",
    ),
)
