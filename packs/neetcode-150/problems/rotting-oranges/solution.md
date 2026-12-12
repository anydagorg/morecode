## Simulating each minute

Scan the whole grid once per minute, find the fresh oranges next to a rotten one, and rot them all
together after the scan. Stop when a scan changes nothing. Each minute costs a full scan.

- Time: O((m · n)²)
- Space: O(m · n)

## Multi-source breadth-first search

Put every rotten orange in the first level of one search. The next level is made of the fresh
oranges beside them, and so on, so only the cells where something can change are looked at. Stopping
once nothing is fresh avoids counting a last empty minute.

```python
from collections import deque


class Solution:
    def orangesRotting(self, grid: list[list[int]]) -> int:
        rows, cols = len(grid), len(grid[0])
        queue: deque[tuple[int, int]] = deque()
        fresh = 0
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] == 2:
                    queue.append((r, c))
                elif grid[r][c] == 1:
                    fresh += 1

        minutes = 0
        while queue and fresh:
            for _ in range(len(queue)):
                r, c = queue.popleft()
                for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                    if 0 <= y < rows and 0 <= x < cols and grid[y][x] == 1:
                        grid[y][x] = 2
                        fresh -= 1
                        queue.append((y, x))
            minutes += 1
        return minutes if fresh == 0 else -1
```

- Time: O(m · n)
- Space: O(m · n)
