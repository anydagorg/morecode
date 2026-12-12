class Solution:
    def lowestCommonAncestor(self, root: "TreeNode", p: "TreeNode", q: "TreeNode") -> "TreeNode":
        return where_they_part(root, min(p.val, q.val), max(p.val, q.val))
