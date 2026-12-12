"""A still drawing: where the sides of the root are in the two lists."""

from visuals import array, column, still, tree

root = tree([3, 9, 20, 4, None, 15, 7]).root


def preorder(node):
    return [node.val, *preorder(node.left), *preorder(node.right)] if node else []


def inorder(node):
    return [*inorder(node.left), node.val, *inorder(node.right)] if node else []


before, between = preorder(root), inorder(root)
size = between.index(before[0])
assert sorted(between[:size]) == sorted(before[1 : size + 1])
still(
    f"The same tree as two lists. The root, `{before[0]}`, comes first in the preorder list. Look it up "
    f"in the in-order list: the {size} values before it, in blue, are its left side. So the next {size} "
    "of the preorder list are too.",
    column(array(before, done=0, open=range(1, size + 1)), title="Preorder: root, left, right"),
    column(array(between, done=size, open=range(size)), title="In order: left, root, right"),
)
