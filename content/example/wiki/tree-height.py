"""The tree: each node waits for its children, then answers."""

from visuals import play, show, tree, waiting

t = tree([3, 9, 20, None, None, 15, 7])
heights = {}


def height(root):
    if len(waiting()) == 1:
        show(
            "How tall is this tree? Ask the root, which has to ask its children first.",
            now([]),
            at="def height",
        )
    if not root:
        return 0
    leaf = not root.left and not root.right  # hide
    if leaf:
        show(
            f"Enter `{root.val}`. It has no children, and an empty subtree has height 0.",
            now(waiting()),
            at=["left =", "right ="],
        )
    else:
        show(
            f"Enter `{root.val}`. It can't answer yet: go to its left child.",
            now(waiting()),
            at="left =",
        )
    left = height(root.left)
    if not leaf:
        show(
            f"Back in `{root.val}`. The left side is {left} tall. Now the right child.",
            now(waiting()),
            at="right =",
        )
    right = height(root.right)
    heights[root] = 1 + max(left, right)  # hide
    stack = waiting()  # hide
    to = f" to `{stack[-2].val}`." if len(stack) > 1 else ". That is the answer."  # hide
    show(
        f"`{root.val}` returns 1 + max({left}, {right}) = {heights[root]}{to}",
        now(stack),
        at="return 1",
    )
    return 1 + max(left, right)


def now(stack):
    """The call at work, the ones that wait for it, and the nodes that have answered."""
    return t.draw(
        now=stack[-1:],
        open=stack,
        done=heights,
        labels={node: f"{tall} tall" for node, tall in heights.items()},
        calls=[f"height({node.val})" for node in stack],
    )


tall = play(height, t.root)
show(
    f"The tree is {tall} tall. Each node was entered once and answered once, children before parents.",
    now([]),
)
