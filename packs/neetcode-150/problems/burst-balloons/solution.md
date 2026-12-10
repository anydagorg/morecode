## Brute force

Try every balloon as the next one to pop and recurse on the shorter list.

```python
class Solution:
    def maxCoins(self, nums: list[int]) -> int:
        def solve(row: list[int]) -> int:
            best = 0
            for i in range(1, len(row) - 1):
                coins = row[i - 1] * row[i] * row[i + 1]
                best = max(best, coins + solve(row[:i] + row[i + 1 :]))
            return best

        return solve([1, *nums, 1])
```

- Time: O(n! · n)
- Space: O(n²)

## Memoisation over ranges

Think about which balloon of a range is popped last. While it is still there, nothing on one side
can touch the other, and when it is finally popped its neighbours are the two borders of the range.
That gives independent subproblems, one for each pair of borders.

```python
from functools import cache


class Solution:
    def maxCoins(self, nums: list[int]) -> int:
        values = [1, *nums, 1]

        @cache
        def dfs(i: int, j: int) -> int:
            return max(
                (
                    dfs(i, k) + values[i] * values[k] * values[j] + dfs(k, j)
                    for k in range(i + 1, j)
                ),
                default=0,
            )

        return dfs(0, len(values) - 1)
```

- Time: O(n³)
- Space: O(n²)

## Dynamic programming by width

The same recurrence without recursion: a range only needs narrower ones, so fill the table in
order of width.

```python
class Solution:
    def maxCoins(self, nums: list[int]) -> int:
        values = [1, *nums, 1]
        n = len(values)
        best = [[0] * n for _ in range(n)]
        for width in range(2, n):
            for i in range(n - width):
                j = i + width
                for k in range(i + 1, j):
                    coins = best[i][k] + values[i] * values[k] * values[j] + best[k][j]
                    best[i][j] = max(best[i][j], coins)
        return best[0][n - 1]
```

- Time: O(n³)
- Space: O(n²)
