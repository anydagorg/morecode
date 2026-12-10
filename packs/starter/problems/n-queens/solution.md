## Backtracking with board scans

Place queens row by row and, before each placement, scan the column and both diagonals above for
another queen.

- Time: O(n! · n)
- Space: O(n²)

## Backtracking with sets

Keep the occupied columns and diagonals in sets, so each test is O(1). A diagonal is identified by
`r + c` or by `r - c`.

```python
class Solution:
    def solveNQueens(self, n: int) -> list[list[str]]:
        columns, down, up = set(), set(), set()
        board = [["."] * n for _ in range(n)]
        found = []

        def place(r: int) -> None:
            if r == n:
                found.append(["".join(row) for row in board])
                return
            for c in range(n):
                if c in columns or r - c in down or r + c in up:
                    continue
                columns.add(c)
                down.add(r - c)
                up.add(r + c)
                board[r][c] = "Q"
                place(r + 1)
                columns.remove(c)
                down.remove(r - c)
                up.remove(r + c)
                board[r][c] = "."

        place(0)
        return found
```

- Time: O(n!)
- Space: O(n²)
