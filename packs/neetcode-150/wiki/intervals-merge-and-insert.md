+++
title = "Merge and insert"
topics = ["Intervals"]
order = 1
problems = ["meeting-rooms", "merge-intervals", "insert-interval"]
+++

Sort by start and keep one block open. The next interval either overlaps the block and makes it
longer, or it starts after the block's end. Then the block is finished.

![Merging four intervals of days into two blocks](visuals/merge-days.json)

Sorting is what makes one look enough. Every interval still to come starts later than this one. So
when this one leaves a gap after the block, all the others do too.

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

To know **how many** run at once, blocks are not enough: [count
overlaps](wiki:intervals-count-overlaps).

## Template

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

In `insert` the list is sorted already, so nothing has to be sorted again. Each interval comes
before the new one, or after it, or melts into it.

## Cost

Merging is **O(n log n) time** for the sort, and O(n) for the walk. `insert` is O(n), as its list
comes sorted. Both use O(n) space for the result.

## Common mistakes

- Taking the new end without `max`. In the animation, 2-3 lies inside 1-5 and would cut the block
  back to day 3.
- Sorting by the end. A long interval that starts early then comes late, and several finished blocks
  would have to be joined again.
- `<` in place of `<=`, when intervals that only touch should join.
- Adding the new interval at the end of the list and sorting it all. It works, but a sorted list was
  given to you so that O(n) is enough.
