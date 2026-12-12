## Sorting

Sort from largest to smallest and read position `k - 1`.

```python
class Solution:
    def findKthLargest(self, nums: list[int], k: int) -> int:
        return sorted(nums, reverse=True)[k - 1]
```

- Time: O(n log n)
- Space: O(n)

## Min-heap of size k

The heap holds the `k` largest values seen. A new value goes in and the smallest is thrown out, so
the top is always the `k`-th largest so far.

```python
from heapq import heappush, heappushpop


class Solution:
    def findKthLargest(self, nums: list[int], k: int) -> int:
        largest: list[int] = []
        for x in nums:
            if len(largest) < k:
                heappush(largest, x)
            else:
                heappushpop(largest, x)
        return largest[0]
```

- Time: O(n log k)
- Space: O(k)

## Quickselect

Pick a random pivot and split the values into those above it, equal to it and below it. Only one
group can hold position `k`, so continue with that one. Keeping the equal values apart matters:
without it, a list of identical numbers takes quadratic time.

```python
import random


class Solution:
    def findKthLargest(self, nums: list[int], k: int) -> int:
        while True:
            pivot = random.choice(nums)
            above = [x for x in nums if x > pivot]
            equal = nums.count(pivot)
            if k <= len(above):
                nums = above
            elif k <= len(above) + equal:
                return pivot
            else:
                k -= len(above) + equal
                nums = [x for x in nums if x < pivot]
```

- Time: O(n) on average, O(n²) in the worst case
- Space: O(n)
