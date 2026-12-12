class Solution:
    def kClosest(self, points: list[list[int]], k: int) -> list[list[int]]:
        return best_k(points, k, lambda point: -(point[0] ** 2 + point[1] ** 2))
