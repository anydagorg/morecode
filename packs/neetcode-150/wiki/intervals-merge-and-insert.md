+++
title = "Merge and insert"
topics = ["Intervals"]
order = 1
problems = ["meeting-rooms", "merge-intervals", "insert-interval"]
+++

Sort by start and keep one block open. The next interval overlaps the block and joins it, or starts
after its end. Then the block is finished.

![Merging four intervals of days into two blocks](visuals/merge-days.json)

## Why one look is enough

![A gap that a later interval closes, and a gap that stays when the intervals are sorted](visuals/intervals-gap-is-final.json)

After sorting, every interval still to come starts later than this one. When this one leaves a gap,
all the others do too. The sort takes **O(n log n) time**, the walk O(n). The result takes O(n)
space.

## The example in code

```python example
def merge(intervals: list[list[int]]) -> list[list[int]]:
    """The blocks that the intervals form together."""
    blocks = []
    for start, end in sorted(intervals):
        if blocks and start <= blocks[-1][1]:
            # `max`, as it may end inside the block
            blocks[-1][1] = max(blocks[-1][1], end)
        else:
            blocks.append([start, end])
    return blocks


merge([[5, 6], [1, 5], [8, 9], [2, 3]])  # [[1, 6], [8, 9]]
```

## Use it when

- You join intervals that overlap, or want the total time that is covered.
- You look for the gaps: they are between one finished block and the next.
- You ask whether any two clash. After sorting, two neighbours do if any do.

> **More detail.**
>
> To know **how many** run at once, blocks are not enough: [count
> overlaps](wiki:intervals-count-overlaps).

## Template

`insert` adds one interval to a sorted list. Each of the others comes before the new one, or after
it, or melts into it.

```python
def insert(intervals: list[list[int]], new: list[int]) -> list[list[int]]:
    """Adds `new` to sorted intervals that do not overlap."""
    start, end = new
    before, after = [], []
    for a, b in intervals:
        if b < start:
            before.append([a, b])  # over before the new one starts
        elif a > end:
            after.append([a, b])  # starts after the new one is over
        else:
            start, end = min(start, a), max(end, b)  # swallow it
    return [*before, [start, end], *after]


def any_clash(meetings: list[list[int]]) -> bool:
    """Whether two meetings overlap; one may start as another ends."""
    meetings = sorted(meetings)
    return any(a[1] > b[0] for a, b in zip(meetings, meetings[1:]))
```

> **More detail.**
>
> In `insert` the list is sorted already, so nothing has to be sorted again. It is O(n) time, and
> O(n) space for the result.

## Common mistakes

![The block cut back to day 3, and the block that keeps its end](visuals/intervals-end-without-max.json)

- Sorting by the end. A long interval that starts early then comes late.
- `<` in place of `<=`, when intervals that only touch should join.
- Adding the new interval at the end of a sorted list and sorting it all. O(n) is enough.

> **More detail.**
>
> Sorted by the end, a long interval that comes late may join several finished blocks again.
>
> Sorting everything again gives the right answer. But the list was given to you sorted, so that
> O(n) is enough.
