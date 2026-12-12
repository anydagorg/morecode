class Solution:
    def validTree(self, n: int, edges: list[list[int]]) -> bool:
        groups = UnionFind(n)
        return all(groups.join(a, b) for a, b in edges) and groups.groups == 1
