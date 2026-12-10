## Recursion

`dfs(i, j)` is the number of edits that turn `word1[i:]` into `word2[j:]`. Equal characters cost
nothing; otherwise try all three edits and keep the cheapest.

```python
class Solution:
    def minDistance(self, word1: str, word2: str) -> int:
        def dfs(i: int, j: int) -> int:
            if i == len(word1):
                return len(word2) - j
            if j == len(word2):
                return len(word1) - i
            if word1[i] == word2[j]:
                return dfs(i + 1, j + 1)
            return 1 + min(dfs(i, j + 1), dfs(i + 1, j), dfs(i + 1, j + 1))

        return dfs(0, 0)
```

- Time: O(3^(m + n))
- Space: O(m + n)

## Dynamic programming

There are only `(m + 1)(n + 1)` pairs of prefixes. Fill `cost[i][j]` from smaller prefixes: the
first row and column are pure additions and removals, and every other cell comes from its upper,
left or diagonal neighbour.

```python
class Solution:
    def minDistance(self, word1: str, word2: str) -> int:
        m, n = len(word1), len(word2)
        cost = [[0] * (n + 1) for _ in range(m + 1)]
        cost[0] = list(range(n + 1))
        for i, a in enumerate(word1, 1):
            cost[i][0] = i
            for j, b in enumerate(word2, 1):
                if a == b:
                    cost[i][j] = cost[i - 1][j - 1]
                else:
                    cost[i][j] = 1 + min(
                        cost[i - 1][j], cost[i][j - 1], cost[i - 1][j - 1]
                    )
        return cost[m][n]
```

- Time: O(m · n)
- Space: O(m · n)

## Two rows

Each row reads only the row before it, so keep two.

```python
class Solution:
    def minDistance(self, word1: str, word2: str) -> int:
        previous = list(range(len(word2) + 1))
        for i, a in enumerate(word1, 1):
            current = [i]
            for j, b in enumerate(word2, 1):
                if a == b:
                    current.append(previous[j - 1])
                else:
                    current.append(
                        1 + min(previous[j], current[j - 1], previous[j - 1])
                    )
            previous = current
        return previous[-1]
```

- Time: O(m · n)
- Space: O(n)
