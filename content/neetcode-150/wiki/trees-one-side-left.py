"""A still drawing: the nodes looked at to find a value, with and without an order."""

from visuals import column, still, tree

wanted = 7
mixed, ordered = tree([5, 8, 2, 9, 1, 3, 7]), tree([5, 2, 8, 1, 3, 7, 9])


def anywhere(node):
    """Each node, one side after the other, until the value is found."""
    if not node:
        return []
    seen = [node]
    for side in (node.left, node.right):
        if seen[-1].val != wanted:
            seen += anywhere(side)
    return seen


def search(node):
    seen = [node]
    while node.val != wanted:
        node = node.left if wanted < node.val else node.right
        seen.append(node)
    return seen


def inside(node):
    return [node.val, *inside(node.left), *inside(node.right)] if node else []


root = ordered.root
assert max(inside(root.left)) < root.val < min(inside(root.right))
every, few = anywhere(mixed.root), search(root)
assert (len(every), len(few)) == (7, 3) and every[-1].val == few[-1].val == wanted

still(
    "Looking for `7`. The marked nodes are the ones you look at.",
    column(
        mixed.draw(open=every[:-1], done=every[-1]),
        title="No order",
        note="Up to all seven nodes.",
    ),
    column(
        ordered.draw(open=few[:-1], done=few[-1]),
        title="Search tree",
        note="`7` is above `5`: go right.",
    ),
)
