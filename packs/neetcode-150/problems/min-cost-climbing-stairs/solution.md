## Recursion

From step `i` you pay `cost[i]` and then take the cheaper of continuing from `i + 1` or `i + 2`.
The same steps are solved again and again.

```python
class Solution:
    def minCostClimbingStairs(self, cost: list[int]) -> int:
        def remaining(i: int) -> int:
            if i >= len(cost):
                return 0
            return cost[i] + min(remaining(i + 1), remaining(i + 2))

        return min(remaining(0), remaining(1))
```

- Time: O(2ⁿ)
- Space: O(n)

## Dynamic programming table

Fill `best[i]`, the cheapest way to arrive at position `i`, from the bottom up. Positions 0 and 1
are free, and the landing is position `len(cost)`.

```python
class Solution:
    def minCostClimbingStairs(self, cost: list[int]) -> int:
        best = [0] * (len(cost) + 1)
        for i in range(2, len(cost) + 1):
            best[i] = min(best[i - 1] + cost[i - 1], best[i - 2] + cost[i - 2])
        return best[-1]
```

- Time: O(n)
- Space: O(n)

## Two variables

Each value uses only the two before it, so keep just those.

```python
class Solution:
    def minCostClimbingStairs(self, cost: list[int]) -> int:
        before, here = 0, 0
        for i in range(2, len(cost) + 1):
            before, here = here, min(here + cost[i - 1], before + cost[i - 2])
        return here
```

- Time: O(n)
- Space: O(1)
