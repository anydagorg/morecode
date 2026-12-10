# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


class Solution:
    def levelOrder(self, root: "TreeNode | None") -> list[list[int]]:
        levels: list[list[int]] = []
        level = [root] if root else []
        while level:
            levels.append([node.val for node in level])
            level = [c for node in level for c in (node.left, node.right) if c]
        return levels
