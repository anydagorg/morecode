You are given a grid of integers `matrix` with `m` rows and `n` columns. Read it along an inward
spiral that starts at the top-left cell: move right across the top row, down the last column, left
across the bottom row and up the first column, then do the same with the smaller grid that is left,
until no cell remains. Return the values in the order you read them.

## Examples

**Example 1**

```
Input: matrix = [[2, 4, 6], [8, 10, 12], [14, 16, 18]]
Output: [2, 4, 6, 12, 18, 16, 14, 8, 10]
```

The outer ring is read first, and the centre value 10 comes last.

**Example 2**

```
Input: matrix = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]
Output: [1, 2, 3, 4, 8, 12, 16, 15, 14, 13, 9, 5, 6, 7, 11, 10]
```

**Example 3**

```
Input: matrix = [[7, -3, 0, 5]]
Output: [7, -3, 0, 5]
```

With a single row, the spiral is just that row.

## Constraints

- `m == len(matrix)` and `n == len(matrix[i])` for every row
- `1 <= m, n <= 10`
- `-100 <= matrix[i][j] <= 100`
