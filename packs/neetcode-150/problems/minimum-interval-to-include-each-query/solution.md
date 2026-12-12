## Brute force

For each query, look at every interval and keep the shortest one that contains it.

```python
class Solution:
    def minInterval(self, intervals: list[list[int]], queries: list[int]) -> list[int]:
        return [
            min((right - left + 1 for left, right in intervals if left <= q <= right), default=-1)
            for q in queries
        ]
```

- Time: O(n · m), for n intervals and m queries
- Space: O(1) besides the answer

## Sorted queries and a min-heap

Answer the queries in increasing order, remembering where each came from. Push every interval that
has started into a heap keyed by length. An interval at the top whose right end is behind the query
is dead for all later queries too, so drop it. The first live top is the shortest interval
containing the query.

```python
from heapq import heappop, heappush


class Solution:
    def minInterval(self, intervals: list[list[int]], queries: list[int]) -> list[int]:
        ordered = sorted(intervals)
        answers = [-1] * len(queries)
        heap: list[tuple[int, int]] = []
        i = 0
        for q, j in sorted((q, j) for j, q in enumerate(queries)):
            while i < len(ordered) and ordered[i][0] <= q:
                left, right = ordered[i]
                heappush(heap, (right - left + 1, right))
                i += 1
            while heap and heap[0][1] < q:
                heappop(heap)
            if heap:
                answers[j] = heap[0][0]
        return answers
```

- Time: O(n log n + m log m)
- Space: O(n + m)
