"""Kth Smallest Element in a BST: the inputs of its cases (scripts/content/build_cases.py)."""

from collections import deque

from common import decode

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[20, 10, 30, None, 15], 2],
    [[8, 5, 11, 3, 7, None, None, 1], 4],
    [[42], 1],
]

CASES = [
    [[0, None, 10**4], 2],
    [[10**4, 0], 1],
    [[2, 1, 3], 3],
    [[4, 2, 6, 1, 3, 5, 7], 4],
]


def valid(root, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    values = [x for x in root if x is not None]
    if not 1 <= k <= len(values) <= 10**4 or not all(0 <= x <= 10**4 for x in values):
        return False
    # A search tree: the in-order values strictly increase.
    stack, node, last = [], decode("TreeNode", root), -1
    while stack or node:
        while node:
            stack.append(node)
            node = node.left
        node = stack.pop()
        if node.val <= last:
            return False
        last, node = node.val, node.right
    return True


def search_tree(values, pick):
    """A search tree over the sorted `values`, in level order; `pick(lo, hi)` chooses each root."""
    out, spans = [], deque([(0, len(values))])
    while spans:
        lo, hi = spans.popleft()
        if lo == hi:
            out.append(None)
            continue
        mid = pick(lo, hi)
        out.append(values[mid])
        spans += [(lo, mid), (mid + 1, hi)]
    return out


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = sorted(rng.sample(range(10**4 + 1), 10**4))
    balanced = search_tree(values, lambda lo, hi: (lo + hi) // 2)
    for k in (1, 5_000, 10**4):
        yield [balanced, k]
    yield [search_tree(values, rng.randrange), 7_777]
    # Chains: 10^4 deep, to the left and to the right, asking for the far end.
    yield [values[-1:] + [x for value in values[-2::-1] for x in (value, None)], 1]
    yield [values[:1] + [x for value in values[1:] for x in (None, value)], 10**4]
