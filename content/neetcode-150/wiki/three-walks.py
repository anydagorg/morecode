"""A still drawing: one tree in the three orders, each node numbered by when its turn comes."""

from collections import deque

from visuals import Node, column, still, tree


def depth_first(node):
    if node:
        yield node
        yield from depth_first(node.left)
        yield from depth_first(node.right)


def by_level(root):
    queue = deque([root])
    while queue:
        node = queue.popleft()
        yield node
        queue.extend(child for child in (node.left, node.right) if child)


def in_order(node):
    if node:
        yield from in_order(node.left)
        yield node
        yield from in_order(node.right)


def drawn(walk, title, note):
    root = Node()
    root.left, root.right = Node(0, Node(), Node()), Node(0, Node(), Node())
    for turn, node in enumerate(walk(root), 1):
        node.val = turn
    return column(tree(root).draw(open=[1, 2, 3]), title=title, note=note)


still(
    "One tree, walked in three orders. The number in a node is its turn, and the first three turns "
    "are marked.",
    drawn(depth_first, "Depth-first", "Finishes one side before the other."),
    drawn(by_level, "Level by level", "Goes down row by row."),
    drawn(in_order, "In order", "Takes left, node, right."),
)
