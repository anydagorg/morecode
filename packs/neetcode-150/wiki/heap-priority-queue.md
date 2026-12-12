+++
title = "Heap and priority queue"
topics = ["Heap / Priority Queue"]
overview = "The smallest is always on top"
problems = [
  "kth-largest-element-in-a-stream",
  "last-stone-weight",
  "k-closest-points-to-origin",
  "kth-largest-element-in-an-array",
  "task-scheduler",
  "design-twitter",
  "find-median-from-data-stream",
]
+++

A heap gives you the smallest item at once and takes new ones cheaply, without keeping everything
sorted. Python's `heapq` is a **min-heap** on a plain list.

## Signals

- "The k largest, closest or most frequent".
- You repeatedly take the best item, change something, and put things back.
- Merging several sorted sources, or ordering events by time.

## Template

```python
import heapq


def k_largest(nums: list[int], k: int) -> list[int]:
    heap: list[int] = []  # the k best so far; the weakest on top
    for x in nums:
        heapq.heappush(heap, x)
        if len(heap) > k:
            heapq.heappop(heap)
    return heap  # heap[0] is the k-th largest


def combine_two_largest(values: list[int], combine) -> list[int]:
    heap = [-x for x in values]  # negate to get a max-heap
    heapq.heapify(heap)
    while len(heap) > 1:
        a, b = -heapq.heappop(heap), -heapq.heappop(heap)
        for result in combine(a, b):
            heapq.heappush(heap, -result)
    return [-x for x in heap]
```

Push tuples to order by something: `(distance, index, item)`.

## Cost

`heapify` is O(n), push and pop are O(log n), and `heap[0]` is O(1). Keeping the k best of n is
**O(n log k) time, O(k) space**. See [Big-O](wiki:big-o#heapq).

## Common mistakes

- Expecting the list to be sorted: only `heap[0]` is guaranteed.
- A min-heap where a max-heap is needed, or forgetting to negate back.
- Ties that fall through to objects that cannot be compared: put a counter or index before them.
- Sorting again after every insertion.
