## Sorting

Count each value, sort the distinct values by their count, and take the first `k`.

```python
class Solution:
    def topKFrequent(self, nums: list[int], k: int) -> list[int]:
        count: dict[int, int] = {}
        for x in nums:
            count[x] = count.get(x, 0) + 1
        return sorted(count, key=count.__getitem__, reverse=True)[:k]
```

- Time: O(n log n)
- Space: O(n)

## Min-heap

Keep a min-heap of at most `k` pairs of `(count, value)`. Whenever it grows past `k`, the pair
popped is the least frequent one, which cannot be part of the answer.

```python
import heapq
from collections import Counter


class Solution:
    def topKFrequent(self, nums: list[int], k: int) -> list[int]:
        heap: list[tuple[int, int]] = []
        for value, count in Counter(nums).items():
            heapq.heappush(heap, (count, value))
            if len(heap) > k:
                heapq.heappop(heap)
        return [value for _, value in heap]
```

- Time: O(n log k)
- Space: O(n)

## Bucket sort

A value occurs between 1 and `len(nums)` times, so the counts can index a list of buckets. Walking
the buckets from the highest count down gives the values in order of frequency without sorting.

```python
from collections import Counter


class Solution:
    def topKFrequent(self, nums: list[int], k: int) -> list[int]:
        buckets: list[list[int]] = [[] for _ in range(len(nums) + 1)]
        for value, count in Counter(nums).items():
            buckets[count].append(value)
        top: list[int] = []
        for bucket in reversed(buckets):
            top.extend(bucket)
            if len(top) >= k:
                break
        return top
```

Since the answer is unique, a bucket never has to be split.

- Time: O(n)
- Space: O(n)
