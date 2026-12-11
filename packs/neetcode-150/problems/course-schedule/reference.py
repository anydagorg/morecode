class Solution:
    def canFinish(self, numCourses: int, prerequisites: list[list[int]]) -> bool:
        unlocks: list[list[int]] = [[] for _ in range(numCourses)]
        waiting = [0] * numCourses
        for course, needed in prerequisites:
            unlocks[needed].append(course)
            waiting[course] += 1

        ready = [course for course in range(numCourses) if waiting[course] == 0]
        for done in ready:  # the list grows while we walk it
            for course in unlocks[done]:
                waiting[course] -= 1
                if waiting[course] == 0:
                    ready.append(course)
        return len(ready) == numCourses
