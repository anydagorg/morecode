## Recursion

Try `+` and `-` for each number in turn, and count the paths that end on `target`.

```python
class Solution:
    def findTargetSumWays(self, nums: list[int], target: int) -> int:
        def dfs(i: int, total: int) -> int:
            if i == len(nums):
                return int(total == target)
            return dfs(i + 1, total + nums[i]) + dfs(i + 1, total - nums[i])

        return dfs(0, 0)
```

- Time: O(2ⁿ)
- Space: O(n)

## Dynamic programming over totals

All totals lie between `-s` and `s`, where `s` is the sum of `nums`, so there are far fewer
distinct states than paths. Go through the numbers once, keeping how many ways reach each total.

```python
class Solution:
    def findTargetSumWays(self, nums: list[int], target: int) -> int:
        ways = {0: 1}
        for x in nums:
            following: dict[int, int] = {}
            for total, count in ways.items():
                for new in (total + x, total - x):
                    following[new] = following.get(new, 0) + count
            ways = following
        return ways.get(target, 0)
```

- Time: O(n · s)
- Space: O(s)

## Counting subsets

Let the numbers given a `-` add up to `m`. The total is then `s - 2m`, so we need the number of
subsets whose sum is `m = (s - target) / 2`. If that is negative or not whole, there is no way.
This is the 0/1 knapsack count; looping `a` downwards uses each number once.

```python
class Solution:
    def findTargetSumWays(self, nums: list[int], target: int) -> int:
        s = sum(nums)
        if abs(target) > s or (s - target) % 2:
            return 0
        m = (s - target) // 2
        ways = [1] + [0] * m
        for x in nums:
            for a in range(m, x - 1, -1):
                ways[a] += ways[a - x]
        return ways[m]
```

- Time: O(n · m)
- Space: O(m)
