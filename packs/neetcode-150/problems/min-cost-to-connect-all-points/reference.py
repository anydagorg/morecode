from heapq import heappop, heappush


class Solution:
    def minCostConnectPoints(self, points: list[list[int]]) -> int:
        in_tree = [False] * len(points)
        heap = [(0, 0)]
        total = 0
        added = 0
        while added < len(points):
            cost, i = heappop(heap)
            if in_tree[i]:
                continue
            in_tree[i] = True
            total += cost
            added += 1
            x, y = points[i]
            for j, (a, b) in enumerate(points):
                if not in_tree[j]:
                    heappush(heap, (abs(x - a) + abs(y - b), j))
        return total
