from collections import Counter, deque
from heapq import heapify, heappop, heappush


class Solution:
    def leastInterval(self, tasks: list[str], n: int) -> int:
        ready = [-count for count in Counter(tasks).values()]
        heapify(ready)
        # Pairs of (the slot after which a letter is free again, its count).
        cooling: deque[tuple[int, int]] = deque()
        time = 0
        while ready or cooling:
            time += 1
            if not ready:
                time = cooling[0][0]
            else:
                remaining = heappop(ready) + 1
                if remaining:
                    cooling.append((time + n, remaining))
            if cooling and cooling[0][0] == time:
                heappush(ready, cooling.popleft()[1])
        return time
