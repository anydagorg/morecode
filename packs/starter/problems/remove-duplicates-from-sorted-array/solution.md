## Set and rewrite

Collect the distinct values with `sorted(set(nums))`, copy them to the front of `nums` and return
their number. It is short, but uses O(n) extra space and does not use the fact that `nums` is
already sorted.

- Time: O(n log n)
- Space: O(n)

## Two pointers

`write` is where the next distinct value goes. Read every item from the second on; when it differs
from its left neighbour, it is a new value: write it at `write` and advance.

```python
class Solution:
    def removeDuplicates(self, nums: list[int]) -> int:
        write = 1
        for read in range(1, len(nums)):
            if nums[read] != nums[read - 1]:
                nums[write] = nums[read]
                write += 1
        return write
```

Writing never overtakes reading, so the neighbour comparison always sees original values.

- Time: O(n)
- Space: O(1)
