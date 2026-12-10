## Backtracking

Read from the left with a count of open parentheses, and try all three meanings of each `*`. Give
up on a branch when the count would go below zero.

- Time: O(3^n)
- Space: O(n)

## Dynamic programming

Only the number of open parentheses matters for what follows, so keep the set of counts that some
choice can reach, as a row of booleans. The string is valid if zero is reachable at the end. This
is fast enough for these limits.

```python
class Solution:
    def checkValidString(self, s: str) -> bool:
        n = len(s)
        reach = [True] + [False] * n
        for c in s:
            after = [False] * (n + 1)
            for k in range(n + 1):
                if not reach[k]:
                    continue
                if c != ")" and k < n:
                    after[k + 1] = True
                if c != "(" and k > 0:
                    after[k - 1] = True
                if c == "*":
                    after[k] = True
            reach = after
        return reach[0]
```

- Time: O(n²)
- Space: O(n)

## Greedy range

The reachable counts have no gaps, so two numbers describe them: the lowest and the highest. `(`
raises both, `)` lowers both and `*` widens the range by one each way. If the highest drops below
zero there are too many `)`. The lowest is never allowed under zero.

```python
class Solution:
    def checkValidString(self, s: str) -> bool:
        low = high = 0
        for c in s:
            low += 1 if c == "(" else -1
            high += -1 if c == ")" else 1
            if high < 0:
                return False
            low = max(low, 0)
        return low == 0
```

- Time: O(n)
- Space: O(1)
