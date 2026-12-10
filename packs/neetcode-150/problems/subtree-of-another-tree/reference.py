# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


class Solution:
    def isSubtree(self, root: "TreeNode | None", subRoot: "TreeNode | None") -> bool:
        # Equal subtrees get the same number: a node is its value and its children's numbers.
        numbers: dict[tuple[int, int, int], int] = {}
        seen: set[int] = set()

        def number(node) -> int:
            if node is None:
                return 0
            shape = (node.val, number(node.left), number(node.right))
            found = numbers.setdefault(shape, len(numbers) + 1)
            seen.add(found)
            return found

        target = number(subRoot)
        seen.clear()
        number(root)
        return target in seen
