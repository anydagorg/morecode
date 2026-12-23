"""A still drawing: a node that is fine beside its parent and breaks a limit from higher up."""

from visuals import column, still, tree

t = tree([5, 2, 8, 1, 3, 4, 9])
root, parent = t.root, t.root.right
node = parent.left
assert node.val < parent.val and not root.val < node.val, "fine for the parent, not for the root"

still(
    "Is `4` in the right place? It is on the right of `5`, so it has to be larger than `5`.",
    column(
        t.draw(open=parent, done=node, labels={node: f"< {parent.val}"}),
        title="Its parent only",
        note="Below `8`, so it passes.",
    ),
    column(
        t.draw(open=[root, parent], bad=node, labels={node: f"> {root.val}"}),
        title="All limits from above",
        note="Not above `5`: caught.",
    ),
)
