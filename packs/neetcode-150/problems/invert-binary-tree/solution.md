## Recursive depth-first search

The mirror of a tree has the mirrored right subtree on the left and the mirrored left subtree on
the right. An empty tree is its own mirror.

```python
class Solution:
    def invertTree(self, root: "TreeNode | None") -> "TreeNode | None":
        if root:
            root.left, root.right = (
                self.invertTree(root.right),
                self.invertTree(root.left),
            )
        return root
```

- Time: O(n)
- Space: O(h), the height of the tree

## Iterative with a stack

The order in which nodes are visited does not matter, as long as each has its children swapped
once. A stack of nodes still to visit does that without recursion.

```python
class Solution:
    def invertTree(self, root: "TreeNode | None") -> "TreeNode | None":
        stack = [root]
        while stack:
            node = stack.pop()
            if node:
                node.left, node.right = node.right, node.left
                stack += (node.left, node.right)
        return root
```

- Time: O(n)
- Space: O(n)
