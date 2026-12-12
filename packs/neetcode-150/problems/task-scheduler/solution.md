## Max-heap and cooldown queue

Run slots one at a time. The heap holds the counts of the letters that may run now, largest first.
After a job runs, its letter waits in a queue until its cooldown is over; the queue stays in order
because the cooldown is the same length every time. When nothing is ready, jump straight to the
next release instead of stepping through idle slots.

```python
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
```

- Time: O(m), for m jobs, since the heap never holds more than 26 counts
- Space: O(1)

## Counting formula

Let the most frequent letter occur `top` times. Its copies cut the schedule into `top - 1` blocks of
`n + 1` slots, followed by a last group made of every letter that also occurs `top` times. If there
are so many other jobs that they overflow the gaps, no slot is idle and the answer is simply the
number of jobs.

```python
from collections import Counter


class Solution:
    def leastInterval(self, tasks: list[str], n: int) -> int:
        counts = Counter(tasks).values()
        top = max(counts)
        tied = sum(count == top for count in counts)
        return max(len(tasks), (top - 1) * (n + 1) + tied)
```

- Time: O(m)
- Space: O(1)
