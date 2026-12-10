## A search from every room

Run a breadth-first search from each empty room until it meets a gate, and write the distance
found. It is correct, but with many rooms and few gates each search can cover the whole grid.

- Time: O((m · n)²)
- Space: O(m · n)

## Multi-source breadth-first search

Search the other way round, from all gates together. Cells leave the queue in order of distance, so
the first time a room is reached is along a shortest walk to its nearest gate. Writing the distance
into the room also marks it as visited, so no extra set is needed.

```python
from collections import deque


class Solution:
    def wallsAndGates(self, rooms: list[list[int]]) -> None:
        rows, cols = len(rooms), len(rooms[0])
        empty = 2147483647
        queue = deque((r, c) for r in range(rows) for c in range(cols) if rooms[r][c] == 0)
        while queue:
            r, c = queue.popleft()
            for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= y < rows and 0 <= x < cols and rooms[y][x] == empty:
                    rooms[y][x] = rooms[r][c] + 1
                    queue.append((y, x))
```

- Time: O(m · n)
- Space: O(m · n)
