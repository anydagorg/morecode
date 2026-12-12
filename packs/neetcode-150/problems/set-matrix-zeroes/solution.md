## Copy of the matrix

Read the zeros from an untouched copy and write the cleared rows and columns into `matrix`.

```python
class Solution:
    def setZeroes(self, matrix: list[list[int]]) -> None:
        original = [row[:] for row in matrix]
        for r, row in enumerate(original):
            for c, value in enumerate(row):
                if value == 0:
                    for k in range(len(row)):
                        matrix[r][k] = 0
                    for other in matrix:
                        other[c] = 0
```

- Time: O(m·n·(m + n))
- Space: O(m·n)

## Row and column sets

Only which rows and columns contain a 0 matters. Collect them first, then clear every cell whose row
or column is among them.

```python
class Solution:
    def setZeroes(self, matrix: list[list[int]]) -> None:
        rows = {r for r, row in enumerate(matrix) if 0 in row}
        cols = {c for row in matrix for c, value in enumerate(row) if value == 0}
        for r, row in enumerate(matrix):
            for c in range(len(row)):
                if r in rows or c in cols:
                    row[c] = 0
```

- Time: O(m·n)
- Space: O(m + n)

## First row and column as markers

The first row and column can hold those marks themselves. Remember first whether either of them had
a 0 of its own, because the marks will overwrite that information. Then mark, clear the inner cells,
and finally clear the first row and column if needed.

```python
class Solution:
    def setZeroes(self, matrix: list[list[int]]) -> None:
        rows, cols = len(matrix), len(matrix[0])
        first_row = 0 in matrix[0]
        first_col = any(row[0] == 0 for row in matrix)
        for r in range(1, rows):
            for c in range(1, cols):
                if matrix[r][c] == 0:
                    matrix[r][0] = 0
                    matrix[0][c] = 0
        for r in range(1, rows):
            for c in range(1, cols):
                if matrix[r][0] == 0 or matrix[0][c] == 0:
                    matrix[r][c] = 0
        if first_row:
            for c in range(cols):
                matrix[0][c] = 0
        if first_col:
            for row in matrix:
                row[0] = 0
```

- Time: O(m·n)
- Space: O(1)
