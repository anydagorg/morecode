## One search per region

Explore each region of `"O"` cells in turn, remembering its cells and whether any of them is on the
edge. If none is, overwrite the remembered cells with `"X"`. This works, but needs extra memory for
the visited cells and for the current region.

- Time: O(m · n)
- Space: O(m · n)

## Search from the border

Turn the question around: only regions connected to the border survive. Mark them by searching
from every border `"O"`, then rewrite the board in one pass. The mark `"S"` doubles as the record of
what has been visited.

```python
class Solution:
    def solve(self, board: list[list[str]]) -> None:
        rows, cols = len(board), len(board[0])

        def mark(r: int, c: int) -> None:
            if 0 <= r < rows and 0 <= c < cols and board[r][c] == "O":
                board[r][c] = "S"
                mark(r + 1, c)
                mark(r - 1, c)
                mark(r, c + 1)
                mark(r, c - 1)

        for r in range(rows):
            mark(r, 0)
            mark(r, cols - 1)
        for c in range(cols):
            mark(0, c)
            mark(rows - 1, c)

        for row in board:
            for c, cell in enumerate(row):
                row[c] = "O" if cell == "S" else "X"
```

The recursion can go as deep as the number of cells, 40,000 here, which is past Python's usual
limit; keeping your own stack or queue of cells avoids that.

- Time: O(m · n)
- Space: O(m · n) for the recursion
