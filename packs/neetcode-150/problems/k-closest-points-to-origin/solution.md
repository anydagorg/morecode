## Sorting

Sort by squared distance, which orders the points exactly as the distance does while staying in
integers, and cut off the first `k`.

```python
class Solution:
    def kClosest(self, points: list[list[int]], k: int) -> list[list[int]]:
        return sorted(points, key=lambda p: p[0] * p[0] + p[1] * p[1])[:k]
```

- Time: O(n log n)
- Space: O(n)

## Max-heap of size k

Hold the best `k` points found so far, with the farthest of them on top. Each new point is pushed
and, once there are more than `k`, the farthest is removed. Distances are negated because `heapq`
is a min-heap.

```python
from heapq import heappush, heappushpop


class Solution:
    def kClosest(self, points: list[list[int]], k: int) -> list[list[int]]:
        farthest: list[tuple[int, int, int]] = []
        for x, y in points:
            entry = (-(x * x + y * y), x, y)
            if len(farthest) < k:
                heappush(farthest, entry)
            else:
                heappushpop(farthest, entry)
        return [[x, y] for _, x, y in farthest]
```

- Time: O(n log k)
- Space: O(k)

## Quickselect

Partition the points around a random pivot distance, as quicksort does, but continue only into the
side that contains position `k`. That is O(n) on average and O(n²) in the worst case.
