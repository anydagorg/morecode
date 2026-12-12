from itertools import pairwise


class Solution:
    def isValidBST(self, root: "TreeNode | None") -> bool:
        return all(a < b for a, b in pairwise(in_order(root)))
