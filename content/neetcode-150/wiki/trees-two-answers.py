"""A still drawing: two trees that differ far below the root, which gets the same two answers."""

from visuals import column, still, tree


def height(node):
    return 1 + max(height(node.left), height(node.right)) if node else 0


def drawn(values, title):
    t = tree(values)
    left, right = height(t.root.left), height(t.root.right)
    assert (left, right) == (1, 2), "both trees give the root the same two answers"
    labels = {9: f"{left} tall", 20: f"{right} tall", 3: f"{1 + max(left, right)} tall"}
    return column(t.draw(now=3, done=[9, 20], labels=labels), title=title)


still(
    "The two trees differ below `20`, but `3` gets the same two answers. It never has to look deeper.",
    drawn([3, 9, 20, None, None, 15, 7], "Two nodes below 20"),
    drawn([3, 9, 20, None, None, None, 7], "One node below 20"),
)
