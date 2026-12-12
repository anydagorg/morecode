## Recursion

The first move goes down or right, and each leaves a smaller grid.

```python
class Solution:
    def uniquePaths(self, m: int, n: int) -> int:
        if m == 1 or n == 1:
            return 1
        return self.uniquePaths(m - 1, n) + self.uniquePaths(m, n - 1)
```

- Time: exponential, proportional to the number of routes
- Space: O(m + n)

## Table

The routes to a cell are those to the cell above plus those to the cell on the left.

```python
class Solution:
    def uniquePaths(self, m: int, n: int) -> int:
        routes = [[1] * n for _ in range(m)]
        for r in range(1, m):
            for c in range(1, n):
                routes[r][c] = routes[r - 1][c] + routes[r][c - 1]
        return routes[-1][-1]
```

- Time: O(m · n)
- Space: O(m · n)

## One row

While filling row by row, the value already in `row[c]` is the cell above, and `row[c - 1]` is the
cell on the left.

```python
class Solution:
    def uniquePaths(self, m: int, n: int) -> int:
        row = [1] * n
        for _ in range(1, m):
            for c in range(1, n):
                row[c] += row[c - 1]
        return row[-1]
```

- Time: O(m · n)
- Space: O(n)

## Counting the orders of the moves

Every route makes `m + n - 2` moves, `m - 1` of them down. Choosing which ones go down fixes the
route.

```python
from math import comb


class Solution:
    def uniquePaths(self, m: int, n: int) -> int:
        return comb(m + n - 2, m - 1)
```

- Time: O(min(m, n)) arithmetic operations
- Space: O(1)
