from itertools import islice


class Solution:
    def kthSmallest(self, root: "TreeNode | None", k: int) -> int:
        return next(islice(in_order(root), k - 1, None))
