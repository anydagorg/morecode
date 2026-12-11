You are given a grid of integers `matrix` with `m` rows and `n` columns. Wherever the grid holds a 0,
clear the whole row and the whole column of that cell, setting every value in them to 0.

Only the zeros present at the start count: a 0 that you write yourself must not clear anything else.

Change `matrix` **in place**. The method returns nothing; the judge looks at `matrix` after the call.
As a challenge, use only a constant amount of extra memory.

## Examples

**Example 1**

```
Input: matrix = [[5, 2, 8], [4, 0, 1], [9, 6, 3]]
Output: [[5, 0, 8], [0, 0, 0], [9, 0, 3]]
```

The only 0 is in the middle, so the middle row and the middle column are cleared.

**Example 2**

```
Input: matrix = [[0, 7, 3, 4], [2, 5, 6, 0], [8, 1, 9, 2]]
Output: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 1, 9, 0]]
```

The two zeros clear the first two rows and the first and last columns.

**Example 3**

```
Input: matrix = [[3, -1], [4, 2]]
Output: [[3, -1], [4, 2]]
```

There is no 0, so nothing changes.

## Constraints

- `m == len(matrix)` and `n == len(matrix[i])` for every row
- `1 <= m, n <= 200`
- `-2^31 <= matrix[i][j] <= 2^31 - 1`
