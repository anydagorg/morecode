## Recursion

For each character of `s`, skip it, or, if it equals the next character needed of `t`, use it. Count
the paths that complete `t`.

```python
class Solution:
    def numDistinct(self, s: str, t: str) -> int:
        def dfs(i: int, j: int) -> int:
            if j == len(t):
                return 1
            if i == len(s):
                return 0
            ways = dfs(i + 1, j)
            if s[i] == t[j]:
                ways += dfs(i + 1, j + 1)
            return ways

        return dfs(0, 0)
```

- Time: O(2^m)
- Space: O(m)

## Dynamic programming

Let `ways[i][j]` count how often the first `j` characters of `t` can be picked from the first `i`
of `s`. The empty text can be picked in one way. Otherwise the count is the one without `s[i - 1]`,
plus, on a match, the count where `s[i - 1]` serves as `t[j - 1]`.

```python
class Solution:
    def numDistinct(self, s: str, t: str) -> int:
        m, n = len(s), len(t)
        ways = [[1] + [0] * n for _ in range(m + 1)]
        for i, a in enumerate(s, 1):
            for j, b in enumerate(t, 1):
                ways[i][j] = ways[i - 1][j]
                if a == b:
                    ways[i][j] += ways[i - 1][j - 1]
        return ways[m][n]
```

- Time: O(m · n)
- Space: O(m · n)

## One row

A row only reads the row above, at the same column and the one to its left. Updating a single row
from right to left keeps the old left value available.

```python
class Solution:
    def numDistinct(self, s: str, t: str) -> int:
        ways = [1] + [0] * len(t)
        for a in s:
            for j in range(len(t), 0, -1):
                if a == t[j - 1]:
                    ways[j] += ways[j - 1]
        return ways[len(t)]
```

- Time: O(m · n)
- Space: O(n)
