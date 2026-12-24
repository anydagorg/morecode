"""A still drawing: the first leaf that each walk meets, in the tree of the animation."""

from collections import deque

from visuals import column, still, tree

t = tree([1, 2, 3, None, 4, None, None, 5])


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


def to_first_leaf(walk):
    """The nodes visited until the first leaf, which is the last of them."""
    seen = []
    for node in walk(t.root):
        seen.append(node)
        if not node.left and not node.right:
            return seen


def turns(seen):
    return {node: f"turn {n}" for n, node in enumerate(seen, 1)}


deep, near = to_first_leaf(depth_first), to_first_leaf(by_level)
assert deep[-1].val == 5 and near[-1].val == 3

still(
    "Which leaf is the nearest to the root? The first one each walk meets is marked.",
    column(
        t.draw(open=deep[:-1], bad=deep[-1], labels=turns(deep)),
        title="Depth-first",
        note="Meets `5`, but `3` is nearer.",
    ),
    column(
        t.draw(open=near[:-1], done=near[-1], labels=turns(near)),
        title="Level by level",
        note="Meets `3`. The rest is no nearer.",
    ),
)
