## Search every path

From each position try every jump length. Memoizing which positions lead to the end brings the
exponential search down to O(n²).

- Time: O(n²) with memoization
- Space: O(n)

## Greedy, from the back

`goal` is the leftmost position known to reach the end. Scanning right to left, a position that can
reach `goal` becomes the new `goal`.

```python
class Solution:
    def canJump(self, nums: list[int]) -> bool:
        goal = len(nums) - 1
        for i in range(len(nums) - 2, -1, -1):
            if i + nums[i] >= goal:
                goal = i
        return goal == 0
```

- Time: O(n)
- Space: O(1)
