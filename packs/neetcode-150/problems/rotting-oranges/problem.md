A crate of fruit is described by a rectangular `grid`. A cell holds `0` when it is empty, `1` for
a fresh orange and `2` for a rotten one.

Rot spreads in steps of one minute: during a step, each rotten orange infects the fresh oranges
directly above, below, left and right of it. Return how many minutes pass until there is no fresh
orange left. If some fresh orange can never be reached, return `-1`.

## Examples

**Example 1**

```
Input: grid = [[2, 1, 0], [1, 1, 0], [0, 1, 1]]
Output: 4
```

The orange in the bottom right corner is the last to go, four steps from the rotten one.

**Example 2**

```
Input: grid = [[2, 0, 1]]
Output: -1
```

The empty cell keeps the rot away from the fresh orange.

**Example 3**

```
Input: grid = [[0, 2, 0]]
Output: 0
```

There is nothing fresh to begin with.

## Constraints

- `1 <= len(grid), len(grid[0]) <= 10`
- Every row has the same length.
- `grid[r][c]` is `0`, `1` or `2`.
