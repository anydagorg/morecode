## Try every top node

Each path has a highest node. For every node, work out the best downward path on each side, add
them to its value (ignoring a negative side), and keep the largest total. The downward sums are
recomputed from scratch each time.

```python
class Solution:
    def maxPathSum(self, root: "TreeNode | None") -> int:
        def downward(node) -> int:
            if node is None:
                return 0
            return max(0, node.val + max(downward(node.left), downward(node.right)))

        best = root.val
        stack = [root]
        while stack:
            node = stack.pop()
            best = max(best, node.val + downward(node.left) + downward(node.right))
            stack += [child for child in (node.left, node.right) if child]
        return best
```

- Time: O(n²) for a tree that is one long chain
- Space: O(n)

## One depth-first pass

Compute each downward sum once, from the children up. While at a node, both sides are known, so
the best path topped by it can be recorded; what goes up to the parent keeps only one side, since a
path cannot fork.

```python
class Solution:
    def maxPathSum(self, root: "TreeNode | None") -> int:
        best = root.val

        def downward(node) -> int:
            nonlocal best
            if node is None:
                return 0
            left = max(downward(node.left), 0)
            right = max(downward(node.right), 0)
            best = max(best, node.val + left + right)
            return node.val + max(left, right)

        downward(root)
        return best
```

- Time: O(n)
- Space: O(h), the height of the tree, for the recursion
