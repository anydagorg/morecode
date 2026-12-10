## Depth-first search for a cycle

Follow each course's prerequisites recursively. A course that is met again while it is still on the
current path closes a cycle. Courses that have been fully checked are remembered, so none is
explored twice.

```python
class Solution:
    def canFinish(self, numCourses: int, prerequisites: list[list[int]]) -> bool:
        needs: list[list[int]] = [[] for _ in range(numCourses)]
        for course, needed in prerequisites:
            needs[course].append(needed)

        state = [0] * numCourses  # 0 unseen, 1 on the path, 2 checked

        def acyclic(course: int) -> bool:
            if state[course] == 1:
                return False
            if state[course] == 2:
                return True
            state[course] = 1
            if not all(acyclic(needed) for needed in needs[course]):
                return False
            state[course] = 2
            return True

        return all(acyclic(course) for course in range(numCourses))
```

- Time: O(V + E) for `V` courses and `E` pairs
- Space: O(V + E)

## Topological sort (Kahn's algorithm)

Count how many prerequisites each course is still waiting for. Courses with none are ready; taking
one lowers the count of every course that needs it, which may make more courses ready. All courses
get taken exactly when there is no cycle. This needs no recursion.

```python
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
```

- Time: O(V + E)
- Space: O(V + E)
