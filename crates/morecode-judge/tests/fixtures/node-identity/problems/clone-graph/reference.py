class Solution:
    def cloneGraph(self, node: "Node | None") -> "Node | None":
        clones = {}

        def clone(original):
            if original not in clones:
                clones[original] = Node(original.val)
                clones[original].neighbors = [clone(n) for n in original.neighbors]
            return clones[original]

        return clone(node) if node else None
