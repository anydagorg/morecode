"""Serialize and Deserialize Binary Tree: the inputs of its cases (scripts/content/build_cases.py).
No source has any, so they are all here. A tree is its level order, with null for a missing child.
"""

import random

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[8, 3, 10, None, 6, None, 14]],
    [[]],
    [[-5, -5, None, -5]],
]


def tree(rng, size, value, lean=0.5):
    """A random tree of `size` nodes; `lean` near 0 or 1 makes it long and thin on one side."""
    out, open_slots = [value()], 2
    nodes = 1
    while nodes < size:
        child = rng.random() < lean
        # Never close the last open slot before every node is placed.
        if not child and open_slots == 1:
            child = True
        out.append(value() if child else None)
        open_slots += 1 if child else -1
        nodes += child
    while out[-1] is None:
        out.pop()
    return out


def chain(values, side):
    """A tree that is one path: every node has only the `side` child."""
    out = [values[0]]
    for value in values[1:]:
        out += [None, value] if side == "right" else [value, None]
    while out[-1] is None:
        out.pop()
    return out


def _edges():
    """Inputs of our own: single nodes, extremes, chains, repeats, and random shapes."""
    yield [[0]]
    yield [[1000]]
    yield [[-1000]]
    yield [[1, 2]]
    yield [[1, None, 2]]
    yield [[1, 2, 3]]
    yield [[1, 2, 3, None, None, 4, 5]]
    yield [[-1, 12, -12, 1, 2, -1, -2]]
    yield [[7] * 7]
    yield [chain([1, 2, 3, 4, 5], "left")]
    yield [chain([1, 2, 3, 4, 5], "right")]
    yield [[1, 2, None, None, 3, 4, None, None, 5]]
    rng = random.Random("morecode:tree:small")
    for size, lean in ((4, 0.5), (6, 0.5), (9, 0.7), (12, 0.3), (20, 0.5), (35, 0.6), (60, 0.5)):
        for top in (2, 1000):
            yield [tree(rng, size, lambda top=top: rng.randint(-top, top), lean)]


CASES = list(_edges())


def valid(root) -> bool:
    """The constraints of problem.md."""
    values = [v for v in root if v is not None]
    return len(values) <= 10**4 and all(-1000 <= v <= 1000 for v in values)


def large(rng):
    """The most nodes a case under 128 KiB can hold (it stores the tree twice): a complete tree of
    all 10,000, then random and one-sided trees of 5,000, the last the deepest."""

    def value():
        return rng.randint(-1000, 1000)

    yield [[value() for _ in range(10**4)]]
    yield [tree(rng, 5000, value)]
    yield [tree(rng, 5000, value, 0.25)]
    yield [chain([value() for _ in range(5000)], "left")]
    yield [chain([value() for _ in range(5000)], "right")]


# A second solution of our own: preorder with a stack instead of recursion.
ALTERNATIVE = """
class Codec:
    def serialize(self, root):
        entries, stack = [], [root]
        while stack:
            node = stack.pop()
            if node is None:
                entries.append(".")
                continue
            entries.append(str(node.val))
            stack.append(node.right)
            stack.append(node.left)
        return " ".join(entries)

    def deserialize(self, data):
        holder = TreeNode()
        slots = [(holder, "left")]
        for entry in data.split():
            parent, side = slots.pop()
            if entry != ".":
                node = TreeNode(int(entry))
                setattr(parent, side, node)
                slots.append((node, "right"))
                slots.append((node, "left"))
        return holder.left
"""
