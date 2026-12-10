## Brute force

Take `max` of each window on its own.

```python
class Solution:
    def maxSlidingWindow(self, nums: list[int], k: int) -> list[int]:
        return [max(nums[i : i + k]) for i in range(len(nums) - k + 1)]
```

- Time: O(n · k)
- Space: O(k) besides the answer

## Heap

Push each value with its index onto a max-heap (negated, since `heapq` is a min-heap). The top may be
an item that has already left the window; pop until it is inside. Older items deeper in the heap do
no harm.

```python
from heapq import heappop, heappush


class Solution:
    def maxSlidingWindow(self, nums: list[int], k: int) -> list[int]:
        heap: list[tuple[int, int]] = []
        maxima: list[int] = []
        for i, x in enumerate(nums):
            heappush(heap, (-x, i))
            if i >= k - 1:
                while heap[0][1] <= i - k:
                    heappop(heap)
                maxima.append(-heap[0][0])
        return maxima
```

- Time: O(n log n)
- Space: O(n)

## Monotonic deque

Keep only the indices that can still become a maximum. A new value makes every smaller value behind
it useless, so pop those from the back; the values in the deque then never increase from front to
back. The front is the window's maximum, and is removed once it falls out on the left.

```python
from collections import deque


class Solution:
    def maxSlidingWindow(self, nums: list[int], k: int) -> list[int]:
        maxima: list[int] = []
        candidates: deque[int] = deque()  # indices; their values never increase
        for i, x in enumerate(nums):
            while candidates and nums[candidates[-1]] < x:
                candidates.pop()
            candidates.append(i)
            if candidates[0] <= i - k:
                candidates.popleft()
            if i >= k - 1:
                maxima.append(nums[candidates[0]])
        return maxima
```

Each index is added once and removed at most once.

- Time: O(n)
- Space: O(k) besides the answer
