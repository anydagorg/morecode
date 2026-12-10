## Brute force

At every node, compute the heights of the two subtrees from scratch and add them. The diameter is
the largest such sum. On a tree shaped like a chain the heights are recomputed over and over.

- Time: O(n²) in the worst case
- Space: O(n)

## One depth-first search

A search that returns heights already knows both children's heights at each node. Their sum is the
longest path that bends at that node, so record the maximum on the way up.

```python
class Solution:
    def diameterOfBinaryTree(self, root: "TreeNode | None") -> int:
        longest = 0

        def height(node: "TreeNode | None") -> int:
            nonlocal longest
            if node is None:
                return 0
            left = height(node.left)
            right = height(node.right)
            longest = max(longest, left + right)
            return 1 + max(left, right)

        height(root)
        return longest
```

- Time: O(n)
- Space: O(h), the height of the tree

## Without recursion

List the nodes so that every parent comes before its children, then go through the list backwards:
both children of a node have their heights stored by the time it is reached.

```python
class Solution:
    def diameterOfBinaryTree(self, root: "TreeNode | None") -> int:
        order = [root] if root else []
        for node in order:  # the list grows while it is read
            order += [child for child in (node.left, node.right) if child]
        height = {None: 0}
        longest = 0
        for node in reversed(order):
            left, right = height[node.left], height[node.right]
            longest = max(longest, left + right)
            height[node] = 1 + max(left, right)
        return longest
```

- Time: O(n)
- Space: O(n)
