+++
title = "Trees"
topics = ["Trees"]
overview = "One root, two children each"
problems = [
  "maximum-depth-of-binary-tree",
  "invert-binary-tree",
  "same-tree",
  "diameter-of-binary-tree",
  "balanced-binary-tree",
  "subtree-of-another-tree",
  "lowest-common-ancestor-of-a-binary-search-tree",
  "binary-tree-level-order-traversal",
  "binary-tree-right-side-view",
  "count-good-nodes-in-binary-tree",
  "validate-binary-search-tree",
  "kth-smallest-element-in-a-bst",
  "construct-binary-tree-from-preorder-and-inorder-traversal",
  "binary-tree-maximum-path-sum",
  "serialize-and-deserialize-binary-tree",
]
+++

A tree problem is nearly always: solve it for the two children, then combine. In MoreCode,
`TreeNode(val, left, right)` is already defined for your solution.

## Signals

- **Depth-first** when the answer of a node depends on its subtrees (height, sums, equality) or on
  the path from the root (bounds, running maximum).
- **Breadth-first** when the question is about levels, or the nearest something.
- A **binary search tree** read in order (left, node, right) gives its values sorted.

## Template

```python
from collections import deque


def height(root) -> int:  # bottom-up: return to the parent
    if not root:
        return 0
    return 1 + max(height(root.left), height(root.right))


def within(root, low=float("-inf"), high=float("inf")) -> bool:  # top-down: pass to the child
    if not root:
        return True
    if not low < root.val < high:
        return False
    return within(root.left, low, root.val) and within(root.right, root.val, high)


def levels(root) -> list[list[int]]:
    queue = deque([root] if root else [])
    found = []
    while queue:
        level = []
        for _ in range(len(queue)):
            node = queue.popleft()
            level.append(node.val)
            queue.extend(child for child in (node.left, node.right) if child)
        found.append(level)
    return found


def in_order(root):
    stack = []
    while stack or root:
        while root:
            stack.append(root)
            root = root.left
        root = stack.pop()
        yield root.val
        root = root.right
```

## Cost

Every node once: **O(n) time**. Recursion uses O(h) space for height h, which is O(log n) when
balanced and O(n) for a chain; a breadth-first queue is as wide as the widest level.

## Common mistakes

- Checking a search tree against each node's children only, not against every ancestor.
- Calling `height` inside another traversal, which is O(n²). Return both facts from one pass.
- Confusing what a function **returns** (the best path ending here) with what it **records** (the
  best path through here).
- Treating `0` as missing: test `if node`, not `if node.val`.

A tree is a [graph](wiki:graphs) with no cycles, so no `visited` set is needed.
