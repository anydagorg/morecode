# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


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
