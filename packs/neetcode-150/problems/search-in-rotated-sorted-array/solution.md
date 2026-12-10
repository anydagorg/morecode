## Linear scan

Check each position in turn. Correct, but it misses the O(log n) target.

```python
class Solution:
    def search(self, nums: list[int], target: int) -> int:
        for i, x in enumerate(nums):
            if x == target:
                return i
        return -1
```

- Time: O(n)
- Space: O(1)

## Find the cut, then search

A first binary search finds the smallest element, where the cut was. Each side of it is sorted,
so an ordinary binary search on the right side finds `target` or shows it can only be on the left.

```python
from bisect import bisect_left


class Solution:
    def search(self, nums: list[int], target: int) -> int:
        left, right = 0, len(nums) - 1
        while left < right:
            mid = (left + right) // 2
            if nums[mid] > nums[right]:
                left = mid + 1
            else:
                right = mid
        low, high = (left, len(nums)) if target <= nums[-1] else (0, left)
        i = bisect_left(nums, target, low, high)
        return i if i < high and nums[i] == target else -1
```

- Time: O(log n)
- Space: O(1)

## One binary search

At every step one half of the range is in order. If `target` lies between that half's ends, keep
it; otherwise keep the other half.

```python
class Solution:
    def search(self, nums: list[int], target: int) -> int:
        left, right = 0, len(nums) - 1
        while left <= right:
            mid = (left + right) // 2
            if nums[mid] == target:
                return mid
            if nums[left] <= nums[mid]:
                if nums[left] <= target < nums[mid]:
                    right = mid - 1
                else:
                    left = mid + 1
            elif nums[mid] < target <= nums[right]:
                left = mid + 1
            else:
                right = mid - 1
        return -1
```

The test is `<=` in `nums[left] <= nums[mid]` because `left` and `mid` are the same position when
two elements remain.

- Time: O(log n)
- Space: O(1)
