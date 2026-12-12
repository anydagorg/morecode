## Depth-first search

Scan every square. A `"1"` starts a new island: count it, then follow its neighbours recursively,
turning each visited square into `"0"` so it is never counted again.

```python
class Solution:
    def numIslands(self, grid: list[list[str]]) -> int:
        rows, cols = len(grid), len(grid[0])

        def sink(r: int, c: int) -> None:
            if 0 <= r < rows and 0 <= c < cols and grid[r][c] == "1":
                grid[r][c] = "0"
                sink(r + 1, c)
                sink(r - 1, c)
                sink(r, c + 1)
                sink(r, c - 1)

        islands = 0
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] == "1":
                    islands += 1
                    sink(r, c)
        return islands
```

- Time: O(m · n)
- Space: O(m · n) for the recursion on a large island

## Search with an explicit stack

One island can hold every square of the grid, which makes the recursion very deep and runs into
Python's recursion limit. Keeping the squares still to visit in a list does the same walk without
that risk. Taking them from the front of a `deque` instead would make it a breadth-first search.

```python
class Solution:
    def numIslands(self, grid: list[list[str]]) -> int:
        rows, cols = len(grid), len(grid[0])
        islands = 0
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] != "1":
                    continue
                islands += 1
                grid[r][c] = "0"
                stack = [(r, c)]
                while stack:
                    i, j = stack.pop()
                    for x, y in ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)):
                        if 0 <= x < rows and 0 <= y < cols and grid[x][y] == "1":
                            grid[x][y] = "0"
                            stack.append((x, y))
        return islands
```

- Time: O(m · n)
- Space: O(m · n)
