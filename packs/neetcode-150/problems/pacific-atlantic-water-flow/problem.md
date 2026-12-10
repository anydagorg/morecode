A rectangular island is divided into square cells, and `heights[r][c]` is the height of the cell in
row `r` and column `c`. The Pacific Ocean lies along the top and left sides of the island, and the
Atlantic Ocean along the bottom and right sides.

Rain water on a cell can move to the cell above, below, left or right of it when that neighbour is
not higher than where the water is now. From a cell on a side of the island, it can run off into
the ocean on that side.

Find every cell from which water can reach both oceans. Return them as `[r, c]` pairs, in any
order.

## Examples

**Example 1**

```
Input: heights = [[3, 3, 3], [3, 1, 3], [3, 3, 3]]
Output: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]]
```

The middle cell is a pit: water that falls there cannot leave. Every other cell can get to both
oceans by moving around the level rim.

**Example 2**

```
Input: heights = [[1, 2, 3], [2, 3, 4]]
Output: [[0, 2], [1, 0], [1, 1], [1, 2]]
```

Water can only move up or left here, so just the cells already on the bottom or right side reach
the Atlantic.

**Example 3**

```
Input: heights = [[7]]
Output: [[0, 0]]
```

## Constraints

- `1 <= len(heights), len(heights[0]) <= 200`
- Every row of `heights` has the same length.
- `0 <= heights[r][c] <= 10^5`
