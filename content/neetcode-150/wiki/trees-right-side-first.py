"""A still drawing: where the second value goes when the right side is built first."""

from visuals import array, column, still, tree

preorder, inorder = [3, 9, 4, 20, 15, 7], [4, 9, 3, 15, 20, 7]
root, second = preorder[:2]
assert inorder.index(second) < inorder.index(root), "the second value is on the left of the root"

still(
    f"The root `{root}` is placed. The next value of the preorder list, `{second}`, belongs to its left side.",
    column(
        array(preorder, now=1),
        tree([root, None, second]).draw(bad=second),
        title="Right side first",
        note=f"`{second}` is on the wrong side.",
    ),
    column(
        array(preorder, now=1),
        tree([root, second]).draw(done=second),
        title="Left side first",
        note=f"`{second}` is where it belongs.",
    ),
)
