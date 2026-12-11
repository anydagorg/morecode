## Binary search and flood fill

If the corner is reachable at time `t`, it is also reachable at any later time. Binary search for
the first time that works, checking each candidate with a depth-first search over cells no higher
than it.

```python
class Solution:
    def swimInWater(self, grid: list[list[int]]) -> int:
        n = len(grid)

        def reachable(t: int) -> bool:
            if grid[0][0] > t:
                return False
            stack = [(0, 0)]
            seen = {(0, 0)}
            while stack:
                r, c = stack.pop()
                if r == n - 1 and c == n - 1:
                    return True
                for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                    if 0 <= nr < n and 0 <= nc < n and (nr, nc) not in seen and grid[nr][nc] <= t:
                        seen.add((nr, nc))
                        stack.append((nr, nc))
            return False

        low, high = 0, n * n - 1
        while low < high:
            mid = (low + high) // 2
            if reachable(mid):
                high = mid
            else:
                low = mid + 1
        return low
```

- Time: O(n² log n)
- Space: O(n²)

## Dijkstra's algorithm

Take a path's cost to be its highest cell. Keep the cells next to the reached area in a min-heap
keyed by that cost, and always expand the cheapest. The cost at which the bottom-right cell comes
out is the answer.

```python
from heapq import heappop, heappush


class Solution:
    def swimInWater(self, grid: list[list[int]]) -> int:
        n = len(grid)
        heap = [(grid[0][0], 0, 0)]
        seen = {(0, 0)}
        while heap:
            time, r, c = heappop(heap)
            if r == n - 1 and c == n - 1:
                return time
            for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= nr < n and 0 <= nc < n and (nr, nc) not in seen:
                    seen.add((nr, nc))
                    heappush(heap, (max(time, grid[nr][nc]), nr, nc))
        return -1
```

- Time: O(n² log n)
- Space: O(n²)
