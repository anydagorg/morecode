## Brute force

Check every triple and put the sorted ones in a set to drop repeats.

- Time: O(n³)
- Space: O(number of triples)

## Sort and two pointers

Sort `nums`. For each first value `a` at index `i`, search the rest for two values adding to `-a`
with a pointer at each end. Sorting makes the repeats easy to skip: they are neighbours. Once `a` is
positive, three values from here on cannot sum to zero.

```python
class Solution:
    def threeSum(self, nums: list[int]) -> list[list[int]]:
        nums.sort()
        found = []
        for i, a in enumerate(nums):
            if a > 0:
                break
            if i > 0 and a == nums[i - 1]:
                continue
            left, right = i + 1, len(nums) - 1
            while left < right:
                total = a + nums[left] + nums[right]
                if total > 0:
                    right -= 1
                elif total < 0:
                    left += 1
                else:
                    found.append([a, nums[left], nums[right]])
                    left += 1
                    right -= 1
                    while left < right and nums[left] == nums[left - 1]:
                        left += 1
        return found
```

- Time: O(n²)
- Space: O(1) besides the output and the sort
