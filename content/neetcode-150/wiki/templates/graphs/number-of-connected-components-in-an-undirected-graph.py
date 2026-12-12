class Solution:
    def countComponents(self, n: int, edges: list[list[int]]) -> int:
        near = neighbours_of(edges)
        seen, groups = set(), 0
        for start in range(n):
            groups += start not in seen
            waiting = [start]
            while waiting:
                node = waiting.pop()
                if node not in seen:
                    seen.add(node)
                    waiting += near[node]
        return groups
