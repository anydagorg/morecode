## Prefix and suffix maxima

Build `left[i]`, the tallest bar up to `i`, and `right[i]`, the tallest from `i` on. Position `i`
holds `min(left[i], right[i]) - height[i]` units.

- Time: O(n)
- Space: O(n)

## Two pointers

Keep one pointer at each end and the maximum seen on each side. If the left maximum is the smaller,
the water at the next left position is decided by it, whatever lies in between: some bar on the
right is at least that tall. So advance that side; otherwise advance the right one.

```python
class Solution:
    def trap(self, height: list[int]) -> int:
        left, right = 0, len(height) - 1
        left_max, right_max = height[left], height[right]
        water = 0
        while left < right:
            if left_max < right_max:
                left += 1
                left_max = max(left_max, height[left])
                water += left_max - height[left]
            else:
                right -= 1
                right_max = max(right_max, height[right])
                water += right_max - height[right]
        return water
```

- Time: O(n)
- Space: O(1)
