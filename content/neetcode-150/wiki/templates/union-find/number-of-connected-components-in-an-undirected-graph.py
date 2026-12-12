class Solution:
    def countComponents(self, n: int, edges: list[list[int]]) -> int:
        groups = UnionFind(n)
        for a, b in edges:
            groups.join(a, b)
        return groups.groups
