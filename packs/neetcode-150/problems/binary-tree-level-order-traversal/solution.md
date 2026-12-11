## Depth-first search with the depth

Pass each node's depth down and append its value to the list for that depth. Visiting the left
child before the right keeps every level in left-to-right order.

```python
class Solution:
    def levelOrder(self, root: "TreeNode | None") -> list[list[int]]:
        levels: list[list[int]] = []

        def visit(node, depth):
            if node is None:
                return
            if depth == len(levels):
                levels.append([])
            levels[depth].append(node.val)
            visit(node.left, depth + 1)
            visit(node.right, depth + 1)

        visit(root, 0)
        return levels
```

- Time: O(n)
- Space: O(n)

## Breadth-first search by level

Hold the nodes of the current level in a list. Record their values, then replace the list with
their children.

```python
class Solution:
    def levelOrder(self, root: "TreeNode | None") -> list[list[int]]:
        levels: list[list[int]] = []
        level = [root] if root else []
        while level:
            levels.append([node.val for node in level])
            level = [c for node in level for c in (node.left, node.right) if c]
        return levels
```

- Time: O(n)
- Space: O(n)
