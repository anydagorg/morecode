class Solution:
    def rightSideView(self, root: "TreeNode | None") -> list[int]:
        return [row[-1].val for row in rows(root)]
