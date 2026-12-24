+++
title = "Matrices in place"
topics = ["Math & Geometry"]
order = 1
problems = ["rotate-image", "set-matrix-zeroes", "spiral-matrix"]
+++

To change a matrix without a second one, find steps that only **swap** cells. Two mirrors make a
quarter turn.

![Turning a 3 by 3 square a quarter to the right with two mirrors](visuals/quarter-turn.json)

## Why a swap needs no copy

![A letter written over another one, beside two letters that change places](visuals/math-swap-keeps.json)

A swap loses nothing, so one matrix is enough: **O(1) extra space**. Every cell is visited a fixed
number of times: **O(rows × cols) time**.

> **More detail.**
>
> Follow one cell to see why two mirrors are a quarter turn. The first takes row `r`, column `c` to
> row `c`, column `r`. The second takes that to column `n - 1 - r`.
>
> So what was in the first row is in the last column, which is what a quarter turn does.
>
> A list you return, as in a spiral, is not counted as extra space.

## The example in code

```python example
def rotate(grid: list[list]) -> None:
    """A quarter turn to the right, in place."""
    for r in range(len(grid)):
        for c in range(r + 1, len(grid)):  # each pair only once
            grid[r][c], grid[c][r] = grid[c][r], grid[r][c]
    for row in grid:
        row.reverse()


grid = [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"]]
rotate(grid)
grid  # [["g", "d", "a"], ["h", "e", "b"], ["i", "f", "c"]]
```

## Use it when

- A square has to be turned or mirrored, and the statement asks for O(1) extra space.
- You read the cells in an unusual order: a spiral, or along the diagonals.
- Cells have to be rewritten because of others in their row or column.

> **More detail.**
>
> For walks from cell to cell, such as islands, see [graphs](wiki:grids-and-flood-fill). When a cell's
> value is built from its neighbours', see [Grid paths](wiki:grid-paths).

## Template

`spiral` reads the cells from the outside in. `spread_zeros` clears the row and the column of every
0, and keeps its notes in the first row and column.

```python
def spiral(matrix: list[list[int]]) -> list[int]:
    """The cells from the outside in, clockwise."""
    top, bottom = 0, len(matrix) - 1
    left, right = 0, len(matrix[0]) - 1
    found = []
    while top <= bottom and left <= right:
        found += matrix[top][left : right + 1]
        found += [matrix[r][right] for r in range(top + 1, bottom + 1)]
        if top < bottom and left < right:  # or the same cells come again
            found += [matrix[bottom][c] for c in range(right - 1, left - 1, -1)]
            found += [matrix[r][left] for r in range(bottom - 1, top, -1)]
        top, bottom, left, right = top + 1, bottom - 1, left + 1, right - 1
    return found


def spread_zeros(matrix: list[list[int]]) -> None:
    """Clears the row and the column of every 0."""
    rows, cols = len(matrix), len(matrix[0])
    first_row = 0 in matrix[0]  # ask before it is used for notes
    first_col = any(row[0] == 0 for row in matrix)
    for r in range(1, rows):
        for c in range(1, cols):
            if matrix[r][c] == 0:
                matrix[r][0] = matrix[0][c] = 0  # note it at the edge
    for r in range(1, rows):
        for c in range(1, cols):
            if matrix[r][0] == 0 or matrix[0][c] == 0:
                matrix[r][c] = 0
    if first_row:
        matrix[0][:] = [0] * cols
    if first_col:
        for row in matrix:
            row[0] = 0
```

> **More detail.**
>
> Notes in the first row and column do no harm: those cells are cleared anyway when their line has
> a 0.

## Common mistakes

![Every pair swapped twice, beside every pair swapped once](visuals/math-swapped-back.json)

- Walking the last row or column of a spiral twice when only one is left.
- Clearing cells while you still look for zeros. The new ones are then taken for old ones.
- `matrix = turned` in the function. The caller's matrix stays as it was: change the cells.
