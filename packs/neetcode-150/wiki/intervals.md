+++
title = "Intervals"
topics = ["Intervals"]
overview = "Spans that overlap"
problems = [
  "meeting-rooms",
  "merge-intervals",
  "insert-interval",
  "non-overlapping-intervals",
  "meeting-rooms-ii",
  "minimum-interval-to-include-each-query",
]
+++

Sort the intervals, then walk them once. Two intervals overlap when each starts before the other
ends: `a_start < b_end and b_start < a_end`.

## Signals

- Pairs of start and end: meetings, bookings, ranges.
- Merge, insert, count conflicts, find how many are open at once, or remove as few as possible.

## Template

```python
import heapq


def merge(intervals: list[list[int]]) -> list[list[int]]:
    merged: list[list[int]] = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def most_kept_apart(intervals: list[list[int]]) -> int:
    kept, free_from = 0, float("-inf")
    for start, end in sorted(intervals, key=lambda pair: pair[1]):
        if start >= free_from:
            kept, free_from = kept + 1, end
    return kept


def most_at_once(intervals: list[list[int]]) -> int:
    ends: list[int] = []  # a heap of the ends still open
    most = 0
    for start, end in sorted(intervals):
        while ends and ends[0] <= start:
            heapq.heappop(ends)
        heapq.heappush(ends, end)
        most = max(most, len(ends))
    return most
```

Sort by **start** to merge or sweep; sort by **end** to keep as many as possible
([greedy](wiki:greedy)).

For many point queries, sort the queries too and sweep once: push each interval that has started
onto a [heap](wiki:heap-priority-queue) ordered by what you want, and drop from the top those that
have ended. Remember each query's original position.

## Cost

**O(n log n)** for the sort; the pass is O(n), or O(n log n) with the heap. Space O(n).

## Common mistakes

- `<` against `<=`: does ending at 5 clash with starting at 5? Read the statement.
- Taking the new end without `max`: the next interval may lie inside the current one.
- Assuming the input is already sorted.
- Inserting by re-sorting when the list is already sorted: copy those before, merge the overlapping,
  copy those after.
