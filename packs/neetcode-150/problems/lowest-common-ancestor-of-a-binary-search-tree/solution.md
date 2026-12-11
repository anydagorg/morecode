## Recursion

The ordering says where `p` and `q` are. If both values are below the current one, both nodes are in
the left subtree; if both are above it, in the right one. Otherwise the current node is the last one
they share.

```python
class Solution:
    def lowestCommonAncestor(
        self, root: "TreeNode", p: "TreeNode", q: "TreeNode"
    ) -> "TreeNode":
        if p.val < root.val and q.val < root.val:
            return self.lowestCommonAncestor(root.left, p, q)
        if p.val > root.val and q.val > root.val:
            return self.lowestCommonAncestor(root.right, p, q)
        return root
```

- Time: O(h), where `h` is the height of the tree
- Space: O(h) for the recursion stack

## Iteration

The same walk needs no stack, since it never goes back up.

```python
class Solution:
    def lowestCommonAncestor(
        self, root: "TreeNode", p: "TreeNode", q: "TreeNode"
    ) -> "TreeNode":
        low, high = sorted((p.val, q.val))
        while True:
            if high < root.val:
                root = root.left
            elif low > root.val:
                root = root.right
            else:
                return root
```

- Time: O(h)
- Space: O(1)
