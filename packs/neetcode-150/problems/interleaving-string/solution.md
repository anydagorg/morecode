## Recursion

With `i` characters of `s1` and `j` of `s2` already used, the next character of `s3` is at `i + j`.
Try taking it from either string.

```python
class Solution:
    def isInterleave(self, s1: str, s2: str, s3: str) -> bool:
        if len(s1) + len(s2) != len(s3):
            return False

        def dfs(i: int, j: int) -> bool:
            k = i + j
            if k == len(s3):
                return True
            if i < len(s1) and s1[i] == s3[k] and dfs(i + 1, j):
                return True
            return j < len(s2) and s2[j] == s3[k] and dfs(i, j + 1)

        return dfs(0, 0)
```

- Time: O(2^(m + n))
- Space: O(m + n)

## Dynamic programming

The recursion reaches the same pair `(i, j)` along many paths. Store for each pair whether the two
prefixes can build the first `i + j` characters of `s3`.

```python
class Solution:
    def isInterleave(self, s1: str, s2: str, s3: str) -> bool:
        m, n = len(s1), len(s2)
        if m + n != len(s3):
            return False
        can = [[False] * (n + 1) for _ in range(m + 1)]
        can[0][0] = True
        for i in range(m + 1):
            for j in range(n + 1):
                if i and can[i - 1][j] and s1[i - 1] == s3[i + j - 1]:
                    can[i][j] = True
                if j and can[i][j - 1] and s2[j - 1] == s3[i + j - 1]:
                    can[i][j] = True
        return can[m][n]
```

- Time: O(m · n)
- Space: O(m · n)

## One row

A row of the table depends only on the row above and on its own left neighbour, so a single row,
updated from left to right, is enough. This answers the question with O(n) extra memory.

```python
class Solution:
    def isInterleave(self, s1: str, s2: str, s3: str) -> bool:
        m, n = len(s1), len(s2)
        if m + n != len(s3):
            return False
        row = [False] * (n + 1)
        for i in range(m + 1):
            for j in range(n + 1):
                if i == 0 and j == 0:
                    row[j] = True
                    continue
                down = i > 0 and row[j] and s1[i - 1] == s3[i + j - 1]
                right = j > 0 and row[j - 1] and s2[j - 1] == s3[i + j - 1]
                row[j] = down or right
        return row[n]
```

- Time: O(m · n)
- Space: O(n)
