class Solution:
    def findRedundantConnection(self, edges: list[list[int]]) -> list[int]:
        links: list[list[int]] = [[] for _ in range(len(edges) + 1)]
        for a, b in edges:
            # If b is already reachable from a, this link closes the loop.
            seen = {a}
            stack = [a]
            while stack:
                for other in links[stack.pop()]:
                    if other not in seen:
                        seen.add(other)
                        stack.append(other)
            if b in seen:
                return [a, b]
            links[a].append(b)
            links[b].append(a)
        return []
