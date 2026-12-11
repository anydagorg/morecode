"""Lowest Common Ancestor of a Binary Search Tree: the inputs of its cases
(scripts/content/build_cases.py). No source has any, so they are all here.
"""

import random
from collections import deque

SMALL = [20, 10, 30, 5, 15, 25, 35]


def level_order(root_value, left, right):
    """The case form of the tree of `root_value` whose children `left` and `right` give."""
    out, queue = [], deque([root_value])
    while queue:
        value = queue.popleft()
        out.append(value)
        if value is not None:
            queue.append(left.get(value))
            queue.append(right.get(value))
    while out[-1] is None:
        out.pop()
    return out


def search_tree(values):
    """The tree that inserting `values` in order builds."""
    left, right = {}, {}
    for value in values[1:]:
        node = values[0]
        while True:
            children = left if value < node else right
            if node not in children:
                children[node] = value
                break
            node = children[node]
    return level_order(values[0], left, right)


def balanced(values):
    """The sorted `values` in the order whose insertion gives a balanced tree."""
    order, queue = [], deque([(0, len(values))])
    while queue:
        low, high = queue.popleft()
        if low < high:
            middle = (low + high) // 2
            order.append(values[middle])
            queue += [(low, middle), (middle + 1, high)]
    return order


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [SMALL, 5, 15],
    [SMALL, 15, 25],
    [SMALL, 30, 25],
]


def _shapes():
    """Inputs of our own: the smallest trees, both orders of p and q, and random shapes."""
    yield [[2, 1], 2, 1]
    yield [[2, 1], 1, 2]
    yield [[1, None, 2], 1, 2]
    yield [SMALL, 35, 5]
    yield [SMALL, 20, 35]
    yield [SMALL, 25, 35]
    yield [[0, -1000000000, 1000000000], -1000000000, 1000000000]
    # A chain, to the left and to the right.
    yield [search_tree([5, 4, 3, 2, 1]), 1, 3]
    yield [search_tree([1, 2, 3, 4, 5]), 4, 5]
    # A zigzag.
    yield [search_tree([1, 9, 2, 8, 3, 7, 4, 6, 5]), 6, 4]
    rng = random.Random("morecode:lca:small")
    for size in (3, 4, 6, 8, 10, 14, 20, 30, 45, 60):
        for _ in range(2):
            values = rng.sample(range(-100, 101), size)
            yield [search_tree(values), *rng.sample(values, 2)]


CASES = list(_shapes())


def valid(root, p, q) -> bool:
    """The constraints of problem.md. The tree is its level order; p and q are values in it."""
    values = [v for v in root if v is not None]
    if not 2 <= len(values) <= 10**5 or len(set(values)) != len(values):
        return False
    if any(not -(10**9) <= v <= 10**9 for v in values):
        return False
    if p == q or p not in values or q not in values:
        return False
    # Each node must lie between the bounds its ancestors give it.
    queue = deque([(-(10**10), 10**10)])
    for value in root:
        low, high = queue.popleft()
        if value is None:
            continue
        if not low < value < high:
            return False
        queue += [(low, value), (value, high)]
    return True


def large(rng):
    """Balanced trees of 10,000 nodes and chains of 5,000, each under 128 KiB."""
    values = sorted(rng.sample(range(-(10**6), 10**6), 10**4))
    tree = search_tree(balanced(values))
    # Two leaves next to each other, two from the far sides, and the root with a leaf.
    yield [tree, values[0], values[1]]
    yield [tree, values[-1], values[0]]
    yield [tree, tree[0], values[-1]]
    yield [tree, *rng.sample(values, 2)]
    # The worst heights: one long chain, with the two nodes at its far end.
    chain = sorted(rng.sample(range(-(10**6), 10**6), 5000))
    right = [chain[0]]
    for value in chain[1:]:
        right += [None, value]
    yield [right, chain[-1], chain[-2]]
    left = [chain[-1]]
    for value in reversed(chain[:-1]):
        left += [value, None]
    left.pop()
    yield [left, chain[0], chain[2500]]


# A second solution of our own: the paths down to p and to q, and the last node they share.
ALTERNATIVE = """
class Solution:
    def lowestCommonAncestor(self, root, p, q):
        def path(target):
            node, nodes = root, []
            while node is not target:
                nodes.append(node)
                node = node.left if target.val < node.val else node.right
            return nodes + [target]

        shared = None
        for a, b in zip(path(p), path(q)):
            if a is not b:
                break
            shared = a
        return shared
"""
