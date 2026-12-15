+++
title = "Scheduling"
topics = ["Heap / Priority Queue"]
order = 3
problems = ["last-stone-weight", "task-scheduler", "design-twitter", "merge-k-sorted-lists"]
+++

Take the best item that is ready, use it, and put back what comes of it. The heap always knows the
next best, though the items change all the time.

![Six tasks in a row, where two of the same kind need a rest between them](visuals/rest-between.json)

Sorting once would not do. After each step something new is in the running, and the order may be
different.

## Use it when

- You take the largest or the smallest again and again, and something goes **back**: what is left of
  it, or the one that follows.
- Several sorted lists become one. The next item is always the first of one of them.
- Things happen in time, and the next to be ready has to go first.

If nothing comes back, sort once and walk through.

## Two kinds of waiting

In the animation, a task that rests is not in the heap: it is not ready, however much of it is left.
It waits in a queue, and the one that went in first is ready first. Keep the two apart, and ask the
queue before each step who has come back.

Here `ready` is the heap, and `resting` is the queue:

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

## Template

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

`merged` holds one item of each source, never more. So it can stop after ten items without having
looked at the rest, which is all that a news feed needs. Python has it as `heapq.merge`.

## Cost

Each item that goes in or out costs **O(log k)** for a heap of k items. Merging n items from k lists
takes O(n log k) time and O(k) space.

## Common mistakes

- Putting everything in the heap at once when only the first of each list can be next.
- Pushing back something that is used up: a count of 0, or the end of a list.
- Giving the task scheduler the rarest task first. The last line of the animation says what it costs.
- Equal items, whose tuples then compare what comes next in them. In `merged` that is `i`, which is
  never in the heap twice.
