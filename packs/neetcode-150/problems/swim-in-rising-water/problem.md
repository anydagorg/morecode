An `n x n` terrain is given as `grid`, where `grid[r][c]` is the height of the cell in row `r` and
column `c`. It is flooding: at time `t` the water level is `t`, and a cell can be swum through once
its height is at most `t`.

You start in the top-left cell and want to get to the bottom-right cell, moving between cells that
share a side. Swimming takes no time at all, so only waiting for the water counts. Return the
earliest time `t` at which such a route exists.

## Examples

**Example 1**

```
Input: grid = [[3, 2], [0, 1]]
Output: 3
```

The starting cell itself is under water only from time 3.

**Example 2**

```
Input: grid = [[0, 6, 7], [1, 8, 5], [2, 3, 4]]
Output: 4
```

At time 4 the route down the left side and along the bottom is open.

**Example 3**

```
Input: grid = [[0]]
Output: 0
```

## Constraints

- `n == len(grid) == len(grid[r])`
- `1 <= n <= 50`
- `0 <= grid[r][c] < n * n`
- All heights are different.
