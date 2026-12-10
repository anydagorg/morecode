## Depth-first search, right child first

Visit the right subtree before the left one. The first node met at each depth is then the
right-most, so record a value whenever the depth is one you have not reached before.

```python
class Solution:
    def rightSideView(self, root: "TreeNode | None") -> list[int]:
        view: list[int] = []

        def visit(node: "TreeNode | None", depth: int) -> None:
            if node is None:
                return
            if depth == len(view):
                view.append(node.val)
            visit(node.right, depth + 1)
            visit(node.left, depth + 1)

        visit(root, 0)
        return view
```

- Time: O(n)
- Space: O(h), the height of the tree

## Breadth-first search by level

Build one level at a time, children from left to right, and take the last node of each.

```python
class Solution:
    def rightSideView(self, root: "TreeNode | None") -> list[int]:
        view: list[int] = []
        level = [root] if root else []
        while level:
            view.append(level[-1].val)
            level = [c for node in level for c in (node.left, node.right) if c]
        return view
```

- Time: O(n)
- Space: O(n), for the widest level
