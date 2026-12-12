class Solution:
    def findRedundantConnection(self, edges: list[list[int]]) -> list[int]:
        groups = UnionFind(len(edges) + 1)
        return next([a, b] for a, b in edges if not groups.join(a, b))
