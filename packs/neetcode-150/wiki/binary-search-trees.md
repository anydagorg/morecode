+++
title = "Binary search trees"
topics = ["Trees"]
order = 3
problems = [
  "lowest-common-ancestor-of-a-binary-search-tree",
  "validate-binary-search-tree",
  "kth-smallest-element-in-a-bst",
]
+++

In a binary search tree, **everything** on the left of a node is smaller than it, and everything on
the right is larger. Not only its two children: the whole of each side.

![Checking each node of a tree against the limits its ancestors set](visuals/search-tree-limits.json)

That one rule gives you two tools:

- **Search.** Compare with the node, and one whole side is out of the question. Go down the other.
- **Sorted order.** Walk left side, node, right side, and the values come from smallest to largest.

## The example in code

```python example
from math import inf


def is_search_tree(node, low=-inf, high=inf) -> bool:
    """Whether every value is between the limits its ancestors set."""
    if not node:
        return True
    if not low < node.val < high:
        return False
    left = is_search_tree(node.left, low, node.val)
    right = is_search_tree(node.right, node.val, high)
    return left and right


left = TreeNode(2, TreeNode(1), TreeNode(3))
right = TreeNode(8, TreeNode(4), TreeNode(9))
is_search_tree(TreeNode(5, left, right))  # False: 4 is on the right of 5
```

## Use it when

- The problem says "binary search tree" or "BST". If your solution never uses the order, look again:
  there is usually a faster one.
- You need the `k`-th smallest, the next larger value, or everything between two values.

In a tree without that order you can't leave a side out: use a plain
[depth-first](wiki:trees-depth-first) walk. For a sorted list, use
[binary search](wiki:binary-search).

## Template

```python
def where_they_part(root, low, high):
    """The lowest node that has both values below it, or is one of them."""
    while root:
        if high < root.val:  # both are on the left
            root = root.left
        elif low > root.val:  # both are on the right
            root = root.right
        else:
            return root
    return None


def in_order(root):
    """The values from the smallest to the largest, one at a time."""
    waiting = []
    while waiting or root:
        while root:  # as far left as it goes
            waiting.append(root)
            root = root.left
        root = waiting.pop()
        yield root.val
        root = root.right
```

`in_order` gives one value at a time, so the `k`-th smallest can stop after `k`. It also checks a
search tree in another way: each value must be larger than the one before.

## Cost

A search takes **O(h) time** for height h: O(log n) in a balanced tree, but O(n) in a chain. The
sorted walk takes O(n) for all values, or O(h + k) for the first `k`. It keeps at most O(h) nodes
waiting.

## Common mistakes

- Comparing each node with its children only. In the animation, `4` is fine below `8` but not below
  `5`.
- Accepting equal values. In these problems all values are different, so use `<`, not `<=`.
- Starting with limits such as 0 or 10,000, which a value may reach. Use `float("-inf")` and
  `float("inf")`.
- Taking O(log n) for granted. Nothing promises that the tree is balanced.
