## Collect and sort

Gather every value with any traversal, sort them and take the one at index `k - 1`.

- Time: O(n log n)
- Space: O(n)

## In-order traversal

Going left, then the node, then right lists a search tree's values in increasing order, with no
sorting needed.

```python
class Solution:
    def kthSmallest(self, root: "TreeNode | None", k: int) -> int:
        values: list[int] = []

        def visit(node):
            if node:
                visit(node.left)
                values.append(node.val)
                visit(node.right)

        visit(root)
        return values[k - 1]
```

- Time: O(n)
- Space: O(n)

## Stop at the k-th node

Run the same traversal with a stack of your own and count down `k`. Nothing past the answer is
visited, and only the path to the current node is kept.

```python
class Solution:
    def kthSmallest(self, root: "TreeNode | None", k: int) -> int:
        stack = []
        node = root
        while True:
            while node:
                stack.append(node)
                node = node.left
            node = stack.pop()
            k -= 1
            if k == 0:
                return node.val
            node = node.right
```

- Time: O(h + k), for a tree of height `h`
- Space: O(h)

If the tree changed often and was queried often, storing the size of each subtree in its node would
let a query walk straight down to the answer in O(h).
