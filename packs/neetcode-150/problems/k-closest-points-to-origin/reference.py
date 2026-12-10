from heapq import heappush, heappushpop


class Solution:
    def kClosest(self, points: list[list[int]], k: int) -> list[list[int]]:
        farthest: list[tuple[int, int, int]] = []
        for x, y in points:
            entry = (-(x * x + y * y), x, y)
            if len(farthest) < k:
                heappush(farthest, entry)
            else:
                heappushpop(farthest, entry)
        return [[x, y] for _, x, y in farthest]
