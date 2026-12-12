## Brute force

Walk the houses, taking or skipping each one, and remember whether house 0 was taken so that the
last house is only taken when it was not.

```python
class Solution:
    def rob(self, nums: list[int]) -> int:
        n = len(nums)
        if n == 1:
            return nums[0]

        def best_from(i: int, took_first: bool) -> int:
            if i >= n or (took_first and i == n - 1):
                return 0
            take = nums[i] + best_from(i + 2, took_first or i == 0)
            return max(take, best_from(i + 1, took_first))

        return best_from(0, False)
```

- Time: O(2ⁿ)
- Space: O(n)

## Two rows with a table

The first and last houses cannot both be taken, so the answer comes from a straight row that
leaves out one of them. Solve each row with a table where `best[i]` covers its first `i` houses.

```python
class Solution:
    def rob(self, nums: list[int]) -> int:
        def row(houses: list[int]) -> int:
            best = [0] * (len(houses) + 2)
            for i, x in enumerate(houses, 2):
                best[i] = max(best[i - 1], best[i - 2] + x)
            return best[-1]

        if len(nums) == 1:
            return nums[0]
        return max(row(nums[1:]), row(nums[:-1]))
```

- Time: O(n)
- Space: O(n)

## Two rows with two variables

A table entry only needs the two before it, so keep just those.

```python
class Solution:
    def rob(self, nums: list[int]) -> int:
        def row(start: int, end: int) -> int:
            before, best = 0, 0
            for i in range(start, end):
                before, best = best, max(best, before + nums[i])
            return best

        if len(nums) == 1:
            return nums[0]
        return max(row(1, len(nums)), row(0, len(nums) - 1))
```

- Time: O(n)
- Space: O(1)
