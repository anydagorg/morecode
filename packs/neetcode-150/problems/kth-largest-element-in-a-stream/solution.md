## Keep Everything Sorted

Keep all the numbers in a sorted list and put each new one in its place with `insort`. The `k`th
largest is then the `k`th from the end.

```python
from bisect import insort


class KthLargest:
    def __init__(self, k: int, nums: list[int]):
        self.k = k
        self.numbers = sorted(nums)

    def add(self, val: int) -> int:
        insort(self.numbers, val)
        return self.numbers[-self.k]
```

- Time: O(n log n) to start; O(n) per `add`, to shift the list
- Space: O(n), growing with every call

## Min-Heap of the k Largest

A number with `k` larger ones above it can never be the answer, since numbers are only added. So
keep just the `k` largest, in a min-heap: the smallest of them, at the root, is the `k`th largest.
Each new value goes in, and if that makes `k + 1`, the smallest is dropped.

```python
from heapq import heapify, heappop, heappush


class KthLargest:
    def __init__(self, k: int, nums: list[int]):
        self.k = k
        self.heap = list(nums)
        heapify(self.heap)
        while len(self.heap) > k:
            heappop(self.heap)

    def add(self, val: int) -> int:
        heappush(self.heap, val)
        if len(self.heap) > self.k:
            heappop(self.heap)
        return self.heap[0]
```

- Time: O(n log n) to start; O(log k) per `add`
- Space: O(n) to start, O(k) afterwards
