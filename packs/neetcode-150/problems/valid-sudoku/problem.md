`board` is a partly filled Sudoku grid with 9 rows of 9 cells. A cell holds one of the digits
`"1"` to `"9"`, or `"."` when it is still blank.

Decide whether the digits placed so far obey the rules of Sudoku: no digit may show up twice in the
same row, twice in the same column, or twice inside one of the nine 3 × 3 boxes that tile the grid.
Return `True` if no rule is broken and `False` otherwise.

Blank cells are ignored, and you do not have to find out whether the puzzle can be completed.

## Examples

**Example 1**

```
Input: board = [
  ["1", ".", ".", ".", "5", ".", ".", ".", "9"],
  [".", "5", ".", ".", ".", "9", "1", ".", "."],
  [".", ".", "9", "1", ".", ".", ".", "5", "."],
  [".", "3", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", "8", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", "4", "."],
  ["7", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", "6", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", "2", ".", ".", "."]
]
Output: true
```

**Example 2**

```
Input: board = [
  ["4", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  ["4", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."]
]
Output: false
```

The first column holds two 4s.

**Example 3**

```
Input: board = [
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", "7", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", "7", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."],
  [".", ".", ".", ".", ".", ".", ".", ".", "."]
]
Output: false
```

The two 7s are in different rows and columns, but both sit in the middle box.

## Constraints

- `len(board) == 9`
- `len(board[i]) == 9`
- `board[i][j]` is one of `"1"` to `"9"`, or `"."`.
