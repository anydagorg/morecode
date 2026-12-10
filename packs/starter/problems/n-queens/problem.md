Place `n` queens on an `n × n` chessboard so that no two attack each other: no two may share a row,
a column or a diagonal. Return every way to do it, in any order.

A solution is a list of `n` strings, one per row from top to bottom, with `Q` for a queen and `.`
for an empty square.

## Examples

**Example 1**

```
Input: n = 4
Output: [[".Q..", "...Q", "Q...", "..Q."], ["..Q.", "Q...", "...Q", ".Q.."]]
```

**Example 2**

```
Input: n = 1
Output: [["Q"]]
```

**Example 3**

```
Input: n = 3
Output: []
```

## Constraints

- `1 <= n <= 9`
