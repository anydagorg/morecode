## Depth-first search

Visit a course's prerequisites before adding the course itself, so the order comes out right. A
course is marked while its search is still open; meeting a marked course again means the chain of
prerequisites has looped.

```python
class Solution:
    def findOrder(self, numCourses: int, prerequisites: list[list[int]]) -> list[int]:
        needs: list[list[int]] = [[] for _ in range(numCourses)]
        for course, needed in prerequisites:
            needs[course].append(needed)

        order: list[int] = []
        state = [0] * numCourses  # 0 new, 1 being searched, 2 done

        def visit(course: int) -> bool:
            if state[course]:
                return state[course] == 2
            state[course] = 1
            if not all(visit(needed) for needed in needs[course]):
                return False
            state[course] = 2
            order.append(course)
            return True

        return order if all(visit(c) for c in range(numCourses)) else []
```

- Time: O(V + E)
- Space: O(V + E)

## Kahn's algorithm

Keep, for each course, how many prerequisites are still unfinished. Take any course whose count is
zero and lower the counts of the courses that were waiting for it. Courses on a cycle never reach
zero, so a short result means there is no valid order.

```python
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
```

- Time: O(V + E)
- Space: O(V + E)
