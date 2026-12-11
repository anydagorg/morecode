## Recursion

Compare the characters at positions `i` and `j`. If they are equal, use them. Otherwise one of the
two cannot be part of the answer, so try skipping each.

```python
class Solution:
    def longestCommonSubsequence(self, text1: str, text2: str) -> int:
        def longest(i: int, j: int) -> int:
            if i == len(text1) or j == len(text2):
                return 0
            if text1[i] == text2[j]:
                return 1 + longest(i + 1, j + 1)
            return max(longest(i + 1, j), longest(i, j + 1))

        return longest(0, 0)
```

- Time: O(2^(m + n))
- Space: O(m + n)

## Table

Let `table[i][j]` be the answer for the first `i` characters of `text1` and the first `j` of
`text2`. It follows from the entries above, to the left, and diagonally above.

```python
class Solution:
    def longestCommonSubsequence(self, text1: str, text2: str) -> int:
        m, n = len(text1), len(text2)
        table = [[0] * (n + 1) for _ in range(m + 1)]
        for i in range(1, m + 1):
            for j in range(1, n + 1):
                if text1[i - 1] == text2[j - 1]:
                    table[i][j] = table[i - 1][j - 1] + 1
                else:
                    table[i][j] = max(table[i - 1][j], table[i][j - 1])
        return table[m][n]
```

- Time: O(m · n)
- Space: O(m · n)

## One row

Keep a single row along the shorter string. Before overwriting an entry, save it: it is the
diagonal neighbour of the next one.

```python
class Solution:
    def longestCommonSubsequence(self, text1: str, text2: str) -> int:
        if len(text2) > len(text1):
            text1, text2 = text2, text1
        row = [0] * (len(text2) + 1)
        for a in text1:
            diagonal = 0
            for j, b in enumerate(text2, 1):
                above = row[j]
                row[j] = diagonal + 1 if a == b else max(above, row[j - 1])
                diagonal = above
        return row[-1]
```

- Time: O(m · n)
- Space: O(min(m, n))
