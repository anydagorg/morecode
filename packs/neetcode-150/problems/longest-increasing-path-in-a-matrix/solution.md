## Brute force

Start a depth-first search from every cell and follow every strictly larger neighbour. The same
cells are explored again and again, once for each way of reaching them.

```python
class Solution:
    def longestIncreasingPath(self, matrix: list[list[int]]) -> int:
        rows, cols = len(matrix), len(matrix[0])

        def dfs(r: int, c: int) -> int:
            length = 1
            for x, y in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= x < rows and 0 <= y < cols and matrix[x][y] > matrix[r][c]:
                    length = max(length, 1 + dfs(x, y))
            return length

        return max(dfs(r, c) for r in range(rows) for c in range(cols))
```

- Time: exponential in the number of cells
- Space: O(m · n) for the call stack

## Depth-first search with memoisation

The longest walk from a cell is the same however you got there. Storing it means every cell is
expanded only once. The steps form no cycle, because values strictly increase, so the recursion
always ends.

```python
class Solution:
    def longestIncreasingPath(self, matrix: list[list[int]]) -> int:
        rows, cols = len(matrix), len(matrix[0])
        best = [[0] * cols for _ in range(rows)]

        def dfs(r: int, c: int) -> int:
            if best[r][c]:
                return best[r][c]
            length = 1
            for x, y in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= x < rows and 0 <= y < cols and matrix[x][y] > matrix[r][c]:
                    length = max(length, 1 + dfs(x, y))
            best[r][c] = length
            return length

        return max(dfs(r, c) for r in range(rows) for c in range(cols))
```

- Time: O(m · n)
- Space: O(m · n)

## Topological order

See the grid as a graph with an edge from each cell to each larger neighbour. Take away all cells
with no smaller neighbour, then all cells that become free, and so on. The number of such layers is
the length of the longest walk, and no recursion is involved.

```python
class Solution:
    def longestIncreasingPath(self, matrix: list[list[int]]) -> int:
        rows, cols = len(matrix), len(matrix[0])

        def around(r: int, c: int):
            for x, y in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= x < rows and 0 <= y < cols:
                    yield x, y

        smaller = [
            [
                sum(matrix[x][y] < matrix[r][c] for x, y in around(r, c))
                for c in range(cols)
            ]
            for r in range(rows)
        ]
        layer = [(r, c) for r in range(rows) for c in range(cols) if not smaller[r][c]]
        length = 0
        while layer:
            length += 1
            following = []
            for r, c in layer:
                for x, y in around(r, c):
                    if matrix[x][y] > matrix[r][c]:
                        smaller[x][y] -= 1
                        if not smaller[x][y]:
                            following.append((x, y))
            layer = following
        return length
```

- Time: O(m · n)
- Space: O(m · n)
