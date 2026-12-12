class Solution:
    def minCostConnectPoints(self, points: list[list[int]]) -> int:
        def distance(a, b):
            return abs(points[a][0] - points[b][0]) + abs(points[a][1] - points[b][1])

        return connect_all(len(points), distance)
