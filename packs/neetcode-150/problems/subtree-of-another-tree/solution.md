## Compare at every node

For each node of `root`, check whether the tree starting there is identical to `subRoot`.

```python
class Solution:
    def isSubtree(self, root: "TreeNode | None", subRoot: "TreeNode | None") -> bool:
        def same(a, b) -> bool:
            if a is None or b is None:
                return a is b
            return a.val == b.val and same(a.left, b.left) and same(a.right, b.right)

        if root is None:
            return False
        return (
            same(root, subRoot)
            or self.isSubtree(root.left, subRoot)
            or self.isSubtree(root.right, subRoot)
        )
```

- Time: O(m·n), for `m` nodes in `root` and `n` in `subRoot`
- Space: O(h), the height of `root`

## Search the serialized trees

A preorder listing that also records every missing child describes a tree completely, so `subRoot`
is a subtree exactly when its listing occurs inside the listing of `root`. The comma before each
entry stops `2` from matching the end of `12`.

```python
class Solution:
    def isSubtree(self, root: "TreeNode | None", subRoot: "TreeNode | None") -> bool:
        def write(node) -> str:
            if node is None:
                return ",#"
            return f",{node.val}" + write(node.left) + write(node.right)

        return write(subRoot) in write(root)
```

- Time: O(m·h + n·h) to build the strings, for trees of height `h`, plus the search
- Space: O(m + n) for the final strings

## Number every subtree shape

Visit the children first and give each node a number looked up from `(value, left number, right
number)`. Two subtrees get the same number exactly when they are identical, so the question becomes
whether `subRoot`'s number occurs anywhere in `root`.

```python
class Solution:
    def isSubtree(self, root: "TreeNode | None", subRoot: "TreeNode | None") -> bool:
        numbers: dict[tuple[int, int, int], int] = {}
        seen: set[int] = set()

        def number(node) -> int:
            if node is None:
                return 0
            shape = (node.val, number(node.left), number(node.right))
            found = numbers.setdefault(shape, len(numbers) + 1)
            seen.add(found)
            return found

        target = number(subRoot)
        seen.clear()
        number(root)
        return target in seen
```

- Time: O(m + n) on average
- Space: O(m + n)
