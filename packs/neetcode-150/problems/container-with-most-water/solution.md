## Brute force

Work out the water for every pair of walls and keep the largest.

```python
class Solution:
    def maxArea(self, height: list[int]) -> int:
        best = 0
        for i in range(len(height)):
            for j in range(i + 1, len(height)):
                best = max(best, min(height[i], height[j]) * (j - i))
        return best
```

- Time: O(n²)
- Space: O(1)

## Two pointers

Start with the widest pair and move one pointer inwards at a time. If the left wall is the lower
one, no container that uses it can beat the current one, because each is narrower and no taller.
It can be dropped for good, and the same holds on the right. When both are equally tall, either
may go.

```python
class Solution:
    def maxArea(self, height: list[int]) -> int:
        left, right = 0, len(height) - 1
        best = 0
        while left < right:
            if height[left] < height[right]:
                best = max(best, height[left] * (right - left))
                left += 1
            else:
                best = max(best, height[right] * (right - left))
                right -= 1
        return best
```

- Time: O(n)
- Space: O(1)
