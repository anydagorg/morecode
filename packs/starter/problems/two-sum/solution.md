## Brute force

Try every pair `(i, j)` with `i < j` and return the first whose values add up to `target`.

- Time: O(n²)
- Space: O(1)

## Hash map, one pass

While walking the list, remember where each value was. At index `i`, the partner of `nums[i]` is
`target - nums[i]`. If it was seen earlier, the answer is that index and `i`. Otherwise record
`nums[i]`.

Looking before recording means a value is never paired with itself, and duplicates still work: the
second `5` finds the first.

```python
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen: dict[int, int] = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
        return []
```

- Time: O(n)
- Space: O(n)
