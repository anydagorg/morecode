## Depth-first search

The area reachable from a land square is one, plus the areas reachable from its four neighbours.
Recording visited squares stops the search from going round in circles and from counting a square
twice.

```python
class Solution:
    def maxAreaOfIsland(self, grid: list[list[int]]) -> int:
        rows, cols = len(grid), len(grid[0])
        seen: set[tuple[int, int]] = set()

        def area(r: int, c: int) -> int:
            if not (0 <= r < rows and 0 <= c < cols) or grid[r][c] == 0 or (r, c) in seen:
                return 0
            seen.add((r, c))
            return 1 + area(r + 1, c) + area(r - 1, c) + area(r, c + 1) + area(r, c - 1)

        return max(area(r, c) for r in range(rows) for c in range(cols))
```

- Time: O(m · n)
- Space: O(m · n)

## Search with a stack

The same search with an explicit stack avoids deep recursion. Turning land into water as it is
pushed replaces the set of visited squares, at the price of changing the input.

```python
class Solution:
    def maxAreaOfIsland(self, grid: list[list[int]]) -> int:
        rows, cols = len(grid), len(grid[0])
        best = 0
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] == 0:
                    continue
                grid[r][c] = 0
                stack = [(r, c)]
                area = 0
                while stack:
                    y, x = stack.pop()
                    area += 1
                    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                        if 0 <= ny < rows and 0 <= nx < cols and grid[ny][nx] == 1:
                            grid[ny][nx] = 0
                            stack.append((ny, nx))
                best = max(best, area)
        return best
```

- Time: O(m · n)
- Space: O(m · n)
