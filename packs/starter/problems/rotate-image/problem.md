The `n × n` list of lists `matrix` is a square image. Turn it a quarter turn clockwise **in
place**: change `matrix` itself and do not allocate a second matrix. The method returns nothing; the
judge looks at `matrix` after the call.

## Examples

**Example 1**

```
Input: matrix = [[1, 2], [3, 4]]
Output: [[3, 1], [4, 2]]
```

**Example 2**

```
Input: matrix = [[5, 1, 9], [2, 4, 8], [13, 3, 6]]
Output: [[13, 2, 5], [3, 4, 1], [6, 8, 9]]
```

**Example 3**

```
Input: matrix = [[7]]
Output: [[7]]
```

## Constraints

- `1 <= n <= 20`
- `-1000 <= matrix[i][j] <= 1000`
