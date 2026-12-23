+++
title = "Scheduling"
topics = ["Heap / Priority Queue"]
order = 3
problems = ["last-stone-weight", "task-scheduler", "design-twitter", "merge-k-sorted-lists"]
+++

Take the best item that is ready, use it, and put back what comes of it. The heap always knows the
next best, though the items change all the time.

![Six tasks in a row, where two of the same kind need a rest between them](visuals/rest-between.json)

## Why sorting once is not enough

![What goes back is in front of a list sorted once, and in its place when the largest is always first](visuals/heap-order-is-old.json)

After each step something new is in the running, and the order may be different. A heap of k items
finds its place in **O(log k) time**, for each item that goes in or out.

## The example in code

A task that rests is not ready, however much of it is left. So it is not in the heap `ready`: it
waits in the queue `resting`, where the one that went in first is ready first.

```python example
from collections import Counter, deque
from heapq import heapify, heappop, heappush


def schedule(tasks: str, rest: int) -> str:
    """The tasks in the order they run; `-` is a slot without one."""
    ready = [(-left, task) for task, left in Counter(tasks).items()]
    heapify(ready)  # the one with the most left on top
    resting = deque()  # (the slot it is ready at, -left, task)
    slots = ""
    while ready or resting:
        if resting and resting[0][0] == len(slots):
            heappush(ready, resting.popleft()[1:])  # back from its rest
        if not ready:
            slots += "-"
            continue
        left, task = heappop(ready)
        slots += task
        if left < -1:  # not its last one
            resting.append((len(slots) + rest, left + 1, task))
    return slots


schedule("AAABBC", 2)  # "ABCAB-A"
```

> **More detail.**
>
> Keep the two kinds of waiting apart, and ask the queue before each step who has come back.

## Use it when

- You take the best again and again, and something goes **back**: what is left, or the one that follows.
- Several sorted lists become one. The next item is always the first of one of them.
- Things happen in time, and the next to be ready has to go first.

> **More detail.**
>
> The best is the largest or the smallest. What is left is what remains of the item you took.
>
> If nothing comes back, sort once and walk through.

## Template

`last_one` puts back what is left. `merged` puts in the one that follows.

```python
import heapq


def last_one(sizes: list[int]) -> int:
    """Two largest meet, and what is left of the larger one goes back."""
    heap = [-size for size in sizes]  # negatives: the largest on top
    heapq.heapify(heap)
    while len(heap) > 1:
        first, second = -heapq.heappop(heap), -heapq.heappop(heap)
        if first > second:
            heapq.heappush(heap, second - first)
    return -heap[0] if heap else 0


def merged(sources):
    """Everything in `sources`, each already sorted, from the smallest on."""
    sources = [iter(source) for source in sources]
    heap = []

    def put_next(i):
        item = next(sources[i], None)
        if item is not None:  # that source may be empty
            heapq.heappush(heap, (item, i))

    for i in range(len(sources)):
        put_next(i)
    while heap:
        item, i = heapq.heappop(heap)
        yield item
        put_next(i)  # the one behind it takes its place
```

The four sizes of the drawing above:

```python example
last_one([9, 6, 5, 4])  # 2: 9 - 6 = 3, 5 - 4 = 1, 3 - 1 = 2
```

> **More detail.**
>
> `merged` holds one item of each source, never more. So it can stop after ten items without having
> looked at the rest, which is all that a news feed needs. Python has it as `heapq.merge`.
>
> Merging n items from k lists takes O(n log k) time and O(k) space.

## Common mistakes

![The rarest task first takes nine slots, and the one with the most remaining first takes seven](visuals/heap-rarest-first.json)

- Putting everything in the heap at once when only the first of each list can be next.
- Pushing back something that is used up: a count of 0, or the end of a list.
- Equal items, whose tuples then compare what comes next in them.

> **More detail.**
>
> In `merged`, what comes next in the tuple is `i`, which is never in the heap twice.
