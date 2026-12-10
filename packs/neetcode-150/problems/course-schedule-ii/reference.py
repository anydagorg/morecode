from collections import deque


class Solution:
    def findOrder(self, numCourses: int, prerequisites: list[list[int]]) -> list[int]:
        unlocks: list[list[int]] = [[] for _ in range(numCourses)]
        waiting = [0] * numCourses
        for course, needed in prerequisites:
            unlocks[needed].append(course)
            waiting[course] += 1

        ready = deque(c for c in range(numCourses) if waiting[c] == 0)
        order: list[int] = []
        while ready:
            done = ready.popleft()
            order.append(done)
            for course in unlocks[done]:
                waiting[course] -= 1
                if waiting[course] == 0:
                    ready.append(course)
        return order if len(order) == numCourses else []
