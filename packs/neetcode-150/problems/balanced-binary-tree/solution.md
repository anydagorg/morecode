## Brute force

Visit each node, measure both subtrees with a separate height function, and fail if they differ by
more than one. Heights deep in the tree are measured many times.

- Time: O(n²) in the worst case
- Space: O(n)

## One depth-first search

Compute heights from the bottom up. Each node gets its children's heights, so it can test the
condition at once. Returning `-1` for "unbalanced" carries the answer to the root without a second
variable, and lets the search stop early.

```python
class Solution:
    def isBalanced(self, root: "TreeNode | None") -> bool:
        def height(node: "TreeNode | None") -> int:
            if node is None:
                return 0
            left = height(node.left)
            if left < 0:
                return -1
            right = height(node.right)
            if right < 0 or abs(left - right) > 1:
                return -1
            return 1 + max(left, right)

        return height(root) >= 0
```

- Time: O(n)
- Space: O(h), the height of the tree

## Without recursion

Order the nodes with parents before children and walk that order backwards, storing each height as
you go. The first node whose children differ by two or more settles the answer.

```python
class Solution:
    def isBalanced(self, root: "TreeNode | None") -> bool:
        order = [root] if root else []
        for node in order:  # the list grows while it is read
            order += [child for child in (node.left, node.right) if child]
        height = {None: 0}
        for node in reversed(order):
            left, right = height[node.left], height[node.right]
            if abs(left - right) > 1:
                return False
            height[node] = 1 + max(left, right)
        return True
```

- Time: O(n)
- Space: O(n)
