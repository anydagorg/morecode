"""A still drawing: what a tree's children report, and what its parents hand down."""

from visuals import column, still, tree

t = tree([8, 3, 10])
root, low, high = t
left, right = (root, low), (root, high)
still(
    "Height is reported up, so it is the return value. Search tree limits are handed down, so they "
    "are arguments.",
    column(
        t.draw(done=[left, right], labels={left: "1 ↑", right: "1 ↑", root: "1 + max(1, 1)"}),
        title="Up: children report",
    ),
    column(
        t.draw(
            open=[left, right],
            labels={left: "below 8 ↓", right: "above 8 ↓", root: "any value"},
        ),
        title="Down: parents instruct",
    ),
)
