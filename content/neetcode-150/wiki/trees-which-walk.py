"""A still drawing: which part of a tree a problem asks about, one technique to a column."""

from visuals import column, still, tree

shape = tree("ABCDEFG")
root, left, right, *last = shape
assert last[:2] == [left.left, left.right]

ordered = tree([5, 2, 8, 1, 3, 7, 9])
wanted, node, path = 7, ordered.root, []
while node.val != wanted:
    path.append(node)
    node = node.left if wanted < node.val else node.right

still(
    "Find the picture that looks like your question. A fourth kind has no tree yet: it builds one.",
    column(
        shape.draw(now=left, open=[root, *last[:2]]),
        title="Depth-first",
        note="What is below a node, or on the path above it.",
    ),
    column(
        shape.draw(open=last),
        title="Level by level",
        note="A row, or the nearest node of some kind.",
    ),
    column(
        ordered.draw(open=path, done=node),
        title="Binary search trees",
        note="The values are in order: smaller left, larger right.",
    ),
)
