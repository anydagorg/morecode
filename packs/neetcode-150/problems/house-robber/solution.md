## Recursion

From house `i`, either skip it and solve from `i + 1`, or take it and solve from `i + 2`. Trying
both at every house repeats the same work again and again.

```python
class Solution:
    def rob(self, nums: list[int]) -> int:
        def best_from(i: int) -> int:
            if i >= len(nums):
                return 0
            return max(best_from(i + 1), nums[i] + best_from(i + 2))

        return best_from(0)
```

- Time: O(2ⁿ)
- Space: O(n)

## Memoization

The answer from house `i` never changes, so compute it once and cache it.

```python
from functools import cache


class Solution:
    def rob(self, nums: list[int]) -> int:
        @cache
        def best_from(i: int) -> int:
            if i >= len(nums):
                return 0
            return max(best_from(i + 1), nums[i] + best_from(i + 2))

        return best_from(0)
```

- Time: O(n)
- Space: O(n)

## Two variables

Go left to right, keeping the best total up to the previous house and the one before it. The new
best is either the previous best, or the older one plus the current house.

```python
class Solution:
    def rob(self, nums: list[int]) -> int:
        before, best = 0, 0
        for x in nums:
            before, best = best, max(best, before + x)
        return best
```

- Time: O(n)
- Space: O(1)
