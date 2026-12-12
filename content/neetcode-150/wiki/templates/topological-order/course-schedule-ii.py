class Solution:
    def findOrder(self, numCourses: int, prerequisites: list[list[int]]) -> list[int]:
        return in_order(range(numCourses), [(b, a) for a, b in prerequisites])
