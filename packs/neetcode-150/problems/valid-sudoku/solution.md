## Check each group separately

Go over the 9 rows, then the 9 columns, then the 9 boxes. For each group, collect its digits and
make sure none appears twice. It is correct, but reads every cell three times and needs three
slightly different loops.

```python
class Solution:
    def isValidSudoku(self, board: list[list[str]]) -> bool:
        columns = [list(column) for column in zip(*board)]
        boxes = [
            [board[r + i][c + j] for i in range(3) for j in range(3)]
            for r in (0, 3, 6)
            for c in (0, 3, 6)
        ]
        for group in board + columns + boxes:
            digits = [cell for cell in group if cell != "."]
            if len(digits) != len(set(digits)):
                return False
        return True
```

- Time: O(n²), for an n × n board
- Space: O(n²) for the copied columns and boxes

## Hash sets, one pass

Keep a set of seen digits for every row, column and box. The box of cell `(r, c)` is
`r // 3 * 3 + c // 3`. A digit already present in any of its three sets breaks a rule.

```python
class Solution:
    def isValidSudoku(self, board: list[list[str]]) -> bool:
        rows: list[set[str]] = [set() for _ in range(9)]
        cols: list[set[str]] = [set() for _ in range(9)]
        boxes: list[set[str]] = [set() for _ in range(9)]
        for r in range(9):
            for c in range(9):
                digit = board[r][c]
                if digit == ".":
                    continue
                box = r // 3 * 3 + c // 3
                if digit in rows[r] or digit in cols[c] or digit in boxes[box]:
                    return False
                rows[r].add(digit)
                cols[c].add(digit)
                boxes[box].add(digit)
        return True
```

- Time: O(n²)
- Space: O(n²)

## Bitmasks

A set of the digits 1 to 9 fits in one integer: bit `d` is on when digit `d` has been seen. This
keeps 27 integers instead of 27 sets.

```python
class Solution:
    def isValidSudoku(self, board: list[list[str]]) -> bool:
        rows = [0] * 9
        cols = [0] * 9
        boxes = [0] * 9
        for r in range(9):
            for c in range(9):
                if board[r][c] == ".":
                    continue
                bit = 1 << int(board[r][c])
                box = r // 3 * 3 + c // 3
                if (rows[r] | cols[c] | boxes[box]) & bit:
                    return False
                rows[r] |= bit
                cols[c] |= bit
                boxes[box] |= bit
        return True
```

- Time: O(n²)
- Space: O(n)
