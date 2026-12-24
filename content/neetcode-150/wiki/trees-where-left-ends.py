"""A still drawing: two trees with one preorder list, told apart by the in-order list."""

from visuals import array, column, still, tree


def preorder(node):
    return [node.val, *preorder(node.left), *preorder(node.right)] if node else []


def inorder(node):
    return [*inorder(node.left), node.val, *inorder(node.right)] if node else []


def drawn(values, title):
    t = tree(values)
    before, between = preorder(t.root), inorder(t.root)
    assert before == [1, 2, 3]
    size = between.index(before[0])
    assert sorted(between[:size]) == sorted(before[1 : size + 1])
    return column(
        array(between, done=size, open=range(size)),
        t.draw(done=1, open=between[:size]),
        title=title,
    )


still(
    "Both trees have the preorder list `1 2 3`. The in-order list, above each tree, shows how many "
    "values are on the left of the root `1`.",
    drawn([1, 2, 3], "In order: one before the root"),
    drawn([1, 2, None, 3], "In order: two before the root"),
)
