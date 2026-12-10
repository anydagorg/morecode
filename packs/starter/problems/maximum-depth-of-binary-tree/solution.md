## Recursive depth-first search

An empty tree has depth `0`; otherwise it is one more than the deeper subtree.

```python
class Solution:
    def maxDepth(self, root: "TreeNode | None") -> int:
        if root is None:
            return 0
        return 1 + max(self.maxDepth(root.left), self.maxDepth(root.right))
```

- Time: O(n)
- Space: O(h), the height of the tree, which is n for a chain

## Breadth-first search by level

Process one level at a time and count the levels. No recursion, so a chain of any length is fine.

```python
class Solution:
    def maxDepth(self, root: "TreeNode | None") -> int:
        level = [root] if root else []
        depth = 0
        while level:
            depth += 1
            level = [c for node in level for c in (node.left, node.right) if c]
        return depth
```

- Time: O(n)
- Space: O(n)
