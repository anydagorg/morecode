## Insertion

Suppose you have every arrangement of the first `k` values. Each arrangement of `k + 1` values comes
from one of them by inserting the new value into one of its `k + 1` gaps, and no two ways give the
same result.

```python
class Solution:
    def permute(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = [[]]
        for x in nums:
            result = [p[:i] + [x] + p[i:] for p in result for i in range(len(p) + 1)]
        return result
```

- Time: O(n · n!)
- Space: O(n · n!) for the output

## Backtracking

Fill the positions one at a time. A `used` flag per value says what is still free; after the
recursive call returns, undo the choice so the next value can take that position.

```python
class Solution:
    def permute(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = []
        chosen: list[int] = []
        used = [False] * len(nums)

        def backtrack() -> None:
            if len(chosen) == len(nums):
                result.append(chosen.copy())
                return
            for i, x in enumerate(nums):
                if used[i]:
                    continue
                used[i] = True
                chosen.append(x)
                backtrack()
                chosen.pop()
                used[i] = False

        backtrack()
        return result
```

- Time: O(n · n!)
- Space: O(n) besides the output

## Swapping in place

Treat `nums[:start]` as already fixed. Swap each remaining value into position `start`, arrange the
rest, then swap it back. This needs neither flags nor a second list.

```python
class Solution:
    def permute(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = []

        def backtrack(start: int) -> None:
            if start == len(nums):
                result.append(nums.copy())
                return
            for i in range(start, len(nums)):
                nums[start], nums[i] = nums[i], nums[start]
                backtrack(start + 1)
                nums[start], nums[i] = nums[i], nums[start]

        backtrack(0)
        return result
```

- Time: O(n · n!)
- Space: O(n) besides the output
