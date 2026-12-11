You get a grid of non-negative integers, `matrix`. A walk starts on any cell and repeatedly steps
to a neighbouring cell above, below, left or right, as long as the value there is strictly larger
than the current one. Diagonal steps are not allowed, and the grid does not wrap around at its
edges.

Return the number of cells on the longest such walk.

## Examples

**Example 1**

```
Input: matrix = [[7, 1, 2], [6, 5, 3], [8, 9, 4]]
Output: 7
```

One longest walk visits 1, 2, 3, 5, 6, 8 and 9.

**Example 2**

```
Input: matrix = [[1, 2, 3], [8, 9, 4], [7, 6, 5]]
Output: 9
```

The values spiral inwards, so a single walk covers the whole grid.

**Example 3**

```
Input: matrix = [[5, 5], [5, 5]]
Output: 1
```

Equal values are not increasing, so no step is possible.

## Constraints

- `1 <= len(matrix) <= 200`
- `1 <= len(matrix[i]) <= 200`
- Every row has the same length.
- `0 <= matrix[i][j] <= 2^31 - 1`
