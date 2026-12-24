"""A still drawing: one added letter moves all the others."""

from visuals import array, column, still

a, b = "lane", "plan"
assert all(x != y for x, y in zip(a, b, strict=True))
top, bottom = ["", *a], [*b, ""]
same = [i for i, (x, y) in enumerate(zip(top, bottom, strict=True)) if x == y]
edits = len(top) - len(same)
assert (same, edits) == ([1, 2, 3], 2)

still(
    "`lane` above `plan`. One added letter moves all the others.",
    column(
        array(a, bad=range(4)),
        array(b, bad=range(4)),
        title="Compared place by place",
        note="No two letters match: 4 edits.",
    ),
    column(
        array(top, done=same),
        array(bottom, done=same),
        title="Letters may move",
        note="Add `p`, remove `e`: 2 edits.",
    ),
)
