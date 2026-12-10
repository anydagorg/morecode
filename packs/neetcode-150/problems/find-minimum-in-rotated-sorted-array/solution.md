## Linear scan

Look at every element. This ignores the order the list is in, and misses the O(log n) target.

```python
class Solution:
    def findMin(self, nums: list[int]) -> int:
        return min(nums)
```

- Time: O(n)
- Space: O(1)

## Binary search

Keep a range that contains the minimum. If `nums[mid] > nums[right]`, the drop from the large
values to the small ones lies after `mid`, so move `left` past it. Otherwise the stretch from
`mid` to `right` is increasing, and nothing after `mid` can be the minimum.

```python
class Solution:
    def findMin(self, nums: list[int]) -> int:
        left, right = 0, len(nums) - 1
        while left < right:
            mid = (left + right) // 2
            if nums[mid] > nums[right]:
                left = mid + 1
            else:
                right = mid
        return nums[left]
```

Compare with the right end, not the left: `nums[mid] > nums[left]` does not say which side the
minimum is on when the range is already in order.

- Time: O(log n)
- Space: O(1)
