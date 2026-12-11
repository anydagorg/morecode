`matrix` is a grid of integers with `m` rows and `n` columns that reads in sorted order: values
never decrease from left to right along a row, and each row starts higher than the row above it
ends. Return `True` if `target` is somewhere in the grid, and `False` if it is not.

Aim for a running time of O(log(m * n)).

## Examples

**Example 1**

```
Input: matrix = [[2, 4, 6], [9, 11, 15], [20, 25, 31]], target = 11
Output: true
```

`11` is in the middle of the second row.

**Example 2**

```
Input: matrix = [[2, 4, 6], [9, 11, 15], [20, 25, 31]], target = 7
Output: false
```

`7` would fall between the first row, which ends at `6`, and the second, which starts at `9`.

**Example 3**

```
Input: matrix = [[5]], target = 5
Output: true
```

## Constraints

- `m == len(matrix)` and `n == len(matrix[i])`
- `1 <= m, n <= 100`
- `-10^4 <= matrix[i][j], target <= 10^4`
- Reading along any row, no value is smaller than the one before it.
- The first value of every row after the top one is greater than the last value of the row before.
