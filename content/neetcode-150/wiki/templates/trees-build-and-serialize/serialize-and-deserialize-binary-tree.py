class Codec:
    def serialize(self, root: "TreeNode | None") -> str:
        return to_text(root)

    def deserialize(self, data: str) -> "TreeNode | None":
        return from_text(data)
