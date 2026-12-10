## Brute force

For every node, look through the whole path from the root for a larger value. On a chain this reads
about n²/2 values.

- Time: O(n²) in the worst case
- Space: O(n)

## Depth-first search with the running maximum

Carry the largest value seen on the current path. Each node compares itself with it, then passes
the updated maximum to its children.

```python
class Solution:
    def goodNodes(self, root: "TreeNode | None") -> int:
        def count(node: "TreeNode | None", highest: int) -> int:
            if node is None:
                return 0
            good = node.val >= highest
            highest = max(highest, node.val)
            return good + count(node.left, highest) + count(node.right, highest)

        return count(root, root.val)
```

- Time: O(n)
- Space: O(h), the height of the tree

## Breadth-first search

The same idea with a queue instead of the call stack: each queued node travels with the maximum of
its own path.

```python
from collections import deque


class Solution:
    def goodNodes(self, root: "TreeNode | None") -> int:
        good = 0
        queue = deque([(root, root.val)])
        while queue:
            node, highest = queue.popleft()
            if node.val >= highest:
                good += 1
                highest = node.val
            for child in (node.left, node.right):
                if child:
                    queue.append((child, highest))
        return good
```

- Time: O(n)
- Space: O(n)
