A map is given as a grid of one-character strings: `"1"` is a square of land and `"0"` a square of
water. Land squares that touch along a side belong to the same island; touching only at a corner
does not join them. Everything outside the grid counts as water.

Count the islands on the map.

## Examples

**Example 1**

```
Input: grid = [["1", "0", "1"], ["0", "1", "0"], ["1", "0", "1"]]
Output: 5
```

The five land squares only meet at their corners, so each is an island of its own.

**Example 2**

```
Input: grid = [["1", "1", "1"], ["1", "0", "1"], ["1", "1", "1"]]
Output: 1
```

The ring of land around the lake is a single island.

**Example 3**

```
Input: grid = [["0", "0", "0", "0"]]
Output: 0
```

## Constraints

- `1 <= len(grid), len(grid[0]) <= 300`
- Every row of `grid` has the same length.
- `grid[i][j]` is `"0"` or `"1"`.
