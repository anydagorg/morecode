"""A still drawing: how often each node is entered when every node measures its height again."""

from collections import Counter

from visuals import column, still, tree

t = tree([1, 2, None, 3, None, 4])
again, once = Counter(), Counter()


def height(node, entered):
    if not node:
        return 0
    entered[node] += 1
    return 1 + max(height(node.left, entered), height(node.right, entered))


def walk(node):
    """The mistake: a walk that calls `height`, a walk of its own, at each node."""
    if node:
        height(node, again)
        walk(node.left)
        walk(node.right)


walk(t.root)
height(t.root, once)
assert set(once.values()) == {1}


def times(entered):
    return {node: f"{n}×" for node, n in entered.items()}


still(
    "How often `height` enters each node of a chain.",
    column(
        t.draw(bad=[node for node in t if again[node] > 1], labels=times(again)),
        title="Called again at every node",
        note=f"{' + '.join(str(again[node]) for node in t)} = {again.total()} visits.",
    ),
    column(
        t.draw(done=list(t), labels=times(once)),
        title="One pass",
        note=f"{once.total()} visits, one for each node.",
    ),
)
