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

A heap has its smallest item ready at any time, and takes new items cheaply. It does not keep
everything sorted: only the top is certain.

## What does your problem ask?

![Three kinds of question: the largest few, the middle, and the largest again and again](visuals/heap-which.json)

- The `k` largest, closest or most frequent: [Top k](wiki:top-k)
- The middle value, while numbers keep coming: [Two heaps](wiki:two-heaps)
- The best item again and again, while others come back or join: [Scheduling](wiki:heap-scheduling)

> **More detail.**
>
> A *priority queue* is a line in which the most urgent goes first. A heap is the usual way to make
> one.

## Why it is fast

![A new value joins a heap at the end and climbs to its place](visuals/heap-push.json)

A push or a pop moves one item along one path of the tree: **O(log n)**. Looking at the top is O(1).

## In the code

A heap is kept in a plain list, row by row. So the parent of place `i` is at `(i - 1) // 2`. This is
how the 2 climbs:

```python example
def push(heap: list[int], x: int) -> None:
    heap.append(x)
    i = len(heap) - 1
    while i > 0 and heap[i] < heap[(i - 1) // 2]:  # too low
        parent = (i - 1) // 2
        heap[i], heap[parent] = heap[parent], heap[i]
        i = parent


heap = [3, 5, 4, 9, 6]
push(heap, 2)
heap  # [2, 5, 3, 9, 6, 4]
```

Python has this built in, as `heapq`:

- `heappush` adds an item, `heappop` takes out the smallest, and `items[0]` looks at it.
- Only `items[0]` has a promised place. The rest of the list is **not** sorted.
- To have the largest on top, store `-x`, and turn the sign back when you take it out.

> **More detail.**
>
> `heapify(items)` makes a heap of a list. For n items at once that is O(n), faster than n pushes.
> See [Big-O](wiki:big-o#heapq).
>
> To order by something else, store tuples: `(distance, point)`. Python compares the first parts, and
> the next ones only when those are equal.
>
> Put a counter in between when the last part can't be compared, as nodes can't:
> `(value, count, node)`.

## When it does not help

- Everything is there from the start, and you need all of it in order: just sort.
- You have to find or remove an item in the middle: a heap has to look at all of them.
