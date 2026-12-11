## Check every subtree

For each node, walk its whole left subtree and right subtree and compare every value with it.

- Time: O(n²)
- Space: O(h)

## Allowed range

Each node must lie strictly between bounds set by its ancestors. Using an explicit stack keeps a long
chain from overflowing the recursion limit.

```python
class Solution:
    def isValidBST(self, root: "TreeNode | None") -> bool:
        stack = [(root, float("-inf"), float("inf"))]
        while stack:
            node, low, high = stack.pop()
            if node is None:
                continue
            if not low < node.val < high:
                return False
            stack.append((node.left, low, node.val))
            stack.append((node.right, node.val, high))
        return True
```

- Time: O(n)
- Space: O(n)

An in-order walk is another way: the values must come out strictly increasing.
