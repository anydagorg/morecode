## Recursive depth-first search

Two empty trees are the same. Otherwise both roots must exist and be equal, and the two left
subtrees and the two right subtrees must be the same in turn.

```python
class Solution:
    def isSameTree(self, p: "TreeNode | None", q: "TreeNode | None") -> bool:
        if p is None or q is None:
            return p is q
        return (
            p.val == q.val
            and self.isSameTree(p.left, q.left)
            and self.isSameTree(p.right, q.right)
        )
```

- Time: O(n), the size of the smaller tree
- Space: O(h), the height of that tree

## Stack of node pairs

Keep the pairs of positions still to be compared on a stack, and stop at the first pair that
differs.

```python
class Solution:
    def isSameTree(self, p: "TreeNode | None", q: "TreeNode | None") -> bool:
        stack = [(p, q)]
        while stack:
            a, b = stack.pop()
            if a is None and b is None:
                continue
            if a is None or b is None or a.val != b.val:
                return False
            stack += ((a.left, b.left), (a.right, b.right))
        return True
```

- Time: O(n)
- Space: O(n)
