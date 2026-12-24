+++
title = "Two heaps"
topics = ["Heap / Priority Queue"]
order = 2
problems = ["find-median-from-data-stream"]
+++

Split the numbers into a smaller and a larger half. The middle is where the two meet: the largest of
the smaller half, and the smallest of the larger one. Two heaps have exactly those on top.

![The median after each of five numbers](visuals/running-median.json)

> **More detail.**
>
> The *median* is the middle value in sorted order, or the average of the two middle ones when their
> count is even.

## Why the tops are enough

![A sorted list knows every place, and two heaps know the two in the middle](visuals/heap-only-the-tops.json)

A new number costs **O(log n) time**, and asking for the median O(1). A sorted list needs O(n) for
each insertion. The space is O(n), as every number may still become the middle.

> **More detail.**
>
> A new number always goes through the smaller half, even a large one. So what moves up is the
> largest of that half, and no number there can ever be above one in the larger half.

## Use it when

- The middle value is asked for **while** numbers keep coming.
- You need the two values on both sides of a cut.
- One group has to give its best, and the other its worst.

> **More detail.**
>
> If the numbers are all there, sort them once. For the largest values and not the middle, one heap
> is enough: see [Top k](wiki:top-k).

## Template

The same as the animation, as a class. `heappushpop` pushes and pops in one step, which is shorter
and faster.

```python
from heapq import heappop, heappush, heappushpop


class Middle:
    """The median of all numbers so far."""

    def __init__(self):
        self.low = []  # the smaller half, as negatives: its largest on top
        self.high = []  # the larger half: its smallest on top

    def add(self, x: int) -> None:
        heappush(self.high, -heappushpop(self.low, -x))
        if len(self.high) > len(self.low):  # the smaller half keeps the extra one
            heappush(self.low, -heappop(self.high))

    def median(self) -> float:
        if len(self.low) > len(self.high):
            return -self.low[0]
        return (self.high[0] - self.low[0]) / 2
```

The five numbers of the animation:

```python example
middle, medians = Middle(), []
for x in [5, 2, 8, 9, 3]:
    middle.add(x)
    medians.append(middle.median())

medians  # [5, 3.5, 5, 6.5, 5]
```

In the last line of `median` the minus is a plus: `self.low[0]` is the negative of the number that is
meant.

## Common mistakes

![Halves of one and four numbers, beside halves of three and two](visuals/heap-uneven-halves.json)

- Letting the halves differ by more than one, as above. Then the tops are not the middle.
- Forgetting a minus. In the smaller half it belongs to every push and every look.
- `//` for the average of the two. The median of 2 and 5 is 3.5.
- Comparing `x` with a top to choose its half. It works, but an empty heap needs a special case.

> **More detail.**
>
> Sending every number the same way, as the template does, needs no special case.
