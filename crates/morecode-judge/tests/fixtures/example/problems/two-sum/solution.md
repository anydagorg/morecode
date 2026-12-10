## One pass with a dictionary

Walk through `nums` once. For each value `x` at index `i`, look up `target - x` in a dictionary of
the values already seen. If it is there, its index and `i` are the answer; otherwise record `x → i`
and move on.

```python
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
```

**Complexity:** O(n) time and O(n) space.
