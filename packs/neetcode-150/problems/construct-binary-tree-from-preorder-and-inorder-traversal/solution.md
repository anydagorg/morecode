## Split and recurse

The first value of `preorder` is the root. Its position in `inorder` tells how many nodes are in
the left subtree, which splits both lists into the parts for each side.

```python
class Solution:
    def buildTree(self, preorder: list[int], inorder: list[int]) -> "TreeNode | None":
        if not preorder:
            return None
        mid = inorder.index(preorder[0])
        left = self.buildTree(preorder[1 : mid + 1], inorder[:mid])
        right = self.buildTree(preorder[mid + 1 :], inorder[mid + 1 :])
        return TreeNode(preorder[0], left, right)
```

- Time: O(n²), from the searches and the slices
- Space: O(n²) for a tree that is one long chain

## Positions in a dictionary

Look each root up in a dictionary of `inorder` positions, and describe a subtree by its range of
`inorder` instead of by copies. Because the left subtree is built first, `preorder` hands out the
roots in exactly the order they are needed.

```python
class Solution:
    def buildTree(self, preorder: list[int], inorder: list[int]) -> "TreeNode | None":
        position = {value: i for i, value in enumerate(inorder)}
        values = iter(preorder)

        def build(lo: int, hi: int):
            if lo == hi:
                return None
            node = TreeNode(next(values))
            mid = position[node.val]
            node.left = build(lo, mid)
            node.right = build(mid + 1, hi)
            return node

        return build(0, len(inorder))
```

- Time: O(n)
- Space: O(n)
