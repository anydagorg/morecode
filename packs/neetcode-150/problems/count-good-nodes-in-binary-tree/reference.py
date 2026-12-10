# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


class Solution:
    def goodNodes(self, root: "TreeNode | None") -> int:
        def count(node: "TreeNode | None", highest: int) -> int:
            if node is None:
                return 0
            good = node.val >= highest
            highest = max(highest, node.val)
            return good + count(node.left, highest) + count(node.right, highest)

        return count(root, root.val)
