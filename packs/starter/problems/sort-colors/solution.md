## Counting sort

Count the three values, then overwrite `nums` with that many `0`s, `1`s and `2`s.

- Time: O(n), two passes
- Space: O(1)

## Three pointers (Dutch national flag)

Everything before `low` is `0`, everything after `high` is `2`, and `low … mid - 1` is `1`. Look at
`nums[mid]`:

- `0`: swap it to `low`, then advance both `low` and `mid`;
- `1`: it is in place, advance `mid`;
- `2`: swap it to `high` and move `high` back, leaving `mid` to examine what came back.

```python
class Solution:
    def sortColors(self, nums: list[int]) -> None:
        low, mid, high = 0, 0, len(nums) - 1
        while mid <= high:
            if nums[mid] == 0:
                nums[low], nums[mid] = nums[mid], nums[low]
                low += 1
                mid += 1
            elif nums[mid] == 1:
                mid += 1
            else:
                nums[mid], nums[high] = nums[high], nums[mid]
                high -= 1
```

- Time: O(n), one pass
- Space: O(1)
