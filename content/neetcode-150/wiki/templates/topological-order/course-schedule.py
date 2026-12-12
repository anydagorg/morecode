class Solution:
    def canFinish(self, numCourses: int, prerequisites: list[list[int]]) -> bool:
        return bool(in_order(range(numCourses), [(b, a) for a, b in prerequisites]))
