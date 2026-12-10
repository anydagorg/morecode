## Recursion with memoization

The number of ways from a step is the sum of the ways after taking one step and after taking two.
Cache each result so it is computed once.

- Time: O(n)
- Space: O(n)

## Two variables

The counts are Fibonacci numbers, so keep just the last two.

```python
class Solution:
    def climbStairs(self, n: int) -> int:
        previous, current = 1, 1
        for _ in range(n - 1):
            previous, current = current, previous + current
        return current
```

- Time: O(n)
- Space: O(1)
