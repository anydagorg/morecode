A piece starts in the top-left cell of a grid with `m` rows and `n` columns and has to reach the
bottom-right cell. Each move takes it one cell to the right or one cell down, and it never leaves
the grid.

Return the number of different routes it can take.

## Examples

**Example 1**

```
Input: m = 2, n = 4
Output: 4
```

The single step down can happen in any of the four columns.

**Example 2**

```
Input: m = 4, n = 4
Output: 20
```

Each route is some ordering of three moves down and three to the right.

**Example 3**

```
Input: m = 1, n = 9
Output: 1
```

With one row, the only route is straight to the right.

## Constraints

- `1 <= m, n <= 100`
- The answer is at most `2 * 10^9`.
