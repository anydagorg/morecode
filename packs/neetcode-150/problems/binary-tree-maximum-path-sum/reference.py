# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


class Solution:
    def maxPathSum(self, root: "TreeNode | None") -> int:
        best = root.val

        def downward(node) -> int:
            """The best sum of a path that starts at `node` and only goes down."""
            nonlocal best
            if node is None:
                return 0
            left = max(downward(node.left), 0)
            right = max(downward(node.right), 0)
            best = max(best, node.val + left + right)
            return node.val + max(left, right)

        downward(root)
        return best
