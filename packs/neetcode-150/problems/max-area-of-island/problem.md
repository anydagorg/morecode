A map is given as a rectangular `grid` in which `1` marks a square of land and `0` a square of
water. Land squares that share a side belong to the same island; touching only at a corner does not
join them. Everything beyond the border of the map is water.

The size of an island is how many squares it has. Return the size of the biggest island, or `0` if
the map has no land.

## Examples

**Example 1**

```
Input: grid = [[1, 1, 0, 0], [0, 1, 0, 1], [0, 0, 1, 1], [1, 0, 1, 0]]
Output: 4
```

The island on the right has four squares; the one at the top left has three.

**Example 2**

```
Input: grid = [[1, 0], [0, 1]]
Output: 1
```

The two squares meet only at a corner, so they are separate islands.

**Example 3**

```
Input: grid = [[0, 0, 0]]
Output: 0
```

## Constraints

- `1 <= len(grid), len(grid[0]) <= 50`
- Every row has the same length.
- `grid[r][c]` is `0` or `1`.
