# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


class Solution:
    def buildTree(self, preorder: list[int], inorder: list[int]) -> "TreeNode | None":
        position = {value: i for i, value in enumerate(inorder)}
        values = iter(preorder)

        def build(lo: int, hi: int):
            """The subtree whose values are inorder[lo:hi]."""
            if lo == hi:
                return None
            node = TreeNode(next(values))
            mid = position[node.val]
            node.left = build(lo, mid)
            node.right = build(mid + 1, hi)
            return node

        return build(0, len(inorder))
