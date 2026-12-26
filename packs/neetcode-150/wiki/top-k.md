+++
title = "Top k"
topics = ["Heap / Priority Queue"]
order = 1
problems = [
  "kth-largest-element-in-a-stream",
  "k-closest-points-to-origin",
  "kth-largest-element-in-an-array",
  "top-k-frequent-elements",
]
+++

To keep the `k` largest, use a heap with the **smallest** of them on top. When one too many is in,
the top is the one that has to go.

![Keeping the three largest of seven numbers](visuals/three-largest.json)

## Why it can go for good

![A number stays while fewer than three are larger, and leaves once three are](visuals/heap-three-larger.json)

A number that has left is never needed again, so the heap never holds more than `k + 1`. Each
item is pushed once: **O(n log k) time and O(k) space**.

> **More detail.**
>
> The smallest on top sounds the wrong way round. But the question at each step is "which of these is
> the weakest?", and that is what the top tells you.
>
> With equal values it works too: when something leaves, `k` others are at least as large.
>
> Sorting everything takes O(n log n) time.

## Use it when

- The question asks for "the `k` largest, closest, most frequent", or for the `k`-th one.
- The numbers arrive one at a time, and the answer is needed after each.
- `k` is much smaller than n.

> **More detail.**
>
> If all is there and n is small, `sorted(nums)[-k:]` is short and good enough. For the middle value,
> see [Two heaps](wiki:two-heaps).

## Template

`add` is the animation, as a class that can be asked at any time. `best_k` does the same for things
that are not numbers: it keeps tuples with the score in front.

```python
import heapq


class TopK:
    """The k largest of all values so far."""

    def __init__(self, k: int):
        self.k = k
        self.heap = []

    def add(self, x) -> None:
        heapq.heappush(self.heap, x)
        if len(self.heap) > self.k:
            heapq.heappop(self.heap)

    def kth(self):
        return self.heap[0]  # the weakest of the k largest


def best_k(items, k: int, score) -> list:
    """The k items with the highest score, in no order."""
    top = TopK(k)
    for item in items:
        top.add((score(item), item))
    return [item for _, item in top.heap]
```

The seven numbers of the animation:

```python example
top = TopK(3)
for x in [5, 2, 8, 4, 9, 1, 6]:
    top.add(x)

top.kth()  # 6: the 3rd largest
sorted(top.heap)  # [6, 8, 9]
```

For the `k` **smallest**, turn the score round: the closest points are those with the highest
`-distance`.

> **More detail.**
>
> Python has this built in as `heapq.nlargest(k, items, key=...)` and `nsmallest`.

## Common mistakes

![A heap with the largest on top gives away the best one, and one with the smallest on top the weakest](visuals/heap-largest-on-top.json)

- Popping before pushing. The new item may be the weakest itself, like `1` in the animation.
- Taking the heap's list for a sorted one. Sort it at the end if the order matters.
- Square roots for distances. `x * x + y * y` gives the same order, with no rounding.

> **More detail.**
>
> With the largest on top, the one that has to go is somewhere at the bottom.
