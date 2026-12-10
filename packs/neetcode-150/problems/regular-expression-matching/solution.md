## Recursion

Compare the fronts of the two strings. When a `*` follows the current symbol, either skip both, or,
if the symbol matches, consume one character of `s` and keep the pattern where it is.

```python
class Solution:
    def isMatch(self, s: str, p: str) -> bool:
        def dfs(i: int, j: int) -> bool:
            if j == len(p):
                return i == len(s)
            first = i < len(s) and p[j] in (s[i], ".")
            if j + 1 < len(p) and p[j + 1] == "*":
                return dfs(i, j + 2) or (first and dfs(i + 1, j))
            return first and dfs(i + 1, j + 1)

        return dfs(0, 0)
```

- Time: exponential, for example on `a*a*a*a*b`
- Space: O(m + n)

## Dynamic programming

The recursion has at most `(m + 1) · (n + 1)` different calls. Fill them in a table, starting where
both strings are used up.

```python
class Solution:
    def isMatch(self, s: str, p: str) -> bool:
        m, n = len(s), len(p)
        match = [[False] * (n + 1) for _ in range(m + 1)]
        match[m][n] = True
        for i in range(m, -1, -1):
            for j in range(n - 1, -1, -1):
                first = i < m and p[j] in (s[i], ".")
                if j + 1 < n and p[j + 1] == "*":
                    match[i][j] = match[i][j + 2] or (first and match[i + 1][j])
                else:
                    match[i][j] = first and match[i + 1][j + 1]
        return match[0][0]
```

- Time: O(m · n)
- Space: O(m · n)

## Two rows

Row `i` reads only itself and row `i + 1`, so two lists are enough.

```python
class Solution:
    def isMatch(self, s: str, p: str) -> bool:
        m, n = len(s), len(p)
        below = [False] * (n + 1)
        for i in range(m, -1, -1):
            row = [False] * n + [i == m]
            for j in range(n - 1, -1, -1):
                first = i < m and p[j] in (s[i], ".")
                if j + 1 < n and p[j + 1] == "*":
                    row[j] = row[j + 2] or (first and below[j])
                else:
                    row[j] = first and below[j + 1]
            below = row
        return below[0]
```

- Time: O(m · n)
- Space: O(n)
