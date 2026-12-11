# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right


class Codec:
    def serialize(self, root: "TreeNode | None") -> str:
        entries: list[str] = []

        def write(node: "TreeNode | None") -> None:
            if node is None:
                entries.append("N")
                return
            entries.append(str(node.val))
            write(node.left)
            write(node.right)

        write(root)
        return ",".join(entries)

    def deserialize(self, data: str) -> "TreeNode | None":
        entries = iter(data.split(","))

        def read() -> "TreeNode | None":
            entry = next(entries)
            if entry == "N":
                return None
            node = TreeNode(int(entry))
            node.left = read()
            node.right = read()
            return node

        return read()
