class Solution:
    def levelOrder(self, root: "TreeNode | None") -> list[list[int]]:
        return [[node.val for node in row] for row in rows(root)]
