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

An interval has a start and an end: a meeting, a booking, a range of days. Sort the intervals, and
one walk through them answers most questions.

![Two intervals that share no hour, and two that do](visuals/overlap-or-not.json)

## What does your problem ask?

- To join intervals that overlap, to add one, or whether any two clash: [Merge and
  insert](wiki:intervals-merge-and-insert)
- How many run at once, how many can be kept, or which one covers a point: [Count
  overlaps](wiki:intervals-count-overlaps)

## When two overlap

There are many ways to overlap, but only two ways not to: one ends before the other starts, or the
other way round. So turn it around. They overlap when **each starts before the other ends**:

```python example
def overlap(a: list[int], b: list[int]) -> bool:
    return a[0] < b[1] and b[0] < a[1]


overlap([1, 4], [4, 7])  # False: one ends as the other starts
overlap([1, 5], [3, 7])  # True: they share 3 and 4
overlap([1, 8], [3, 5])  # True: one inside the other
```

Is it a clash when one ends at 4 and the next starts at 4? For meetings it is not. In *Merge
Intervals* it counts as one block. The statement says so, or an example shows it. It decides between
`<` and `<=` everywhere in your code.

## Sort by start or by end?

- By **start** to walk through time: what comes next can only join what is open now.
- By **end** to keep as many as you can: the one that ends first leaves the most room.

## Cost

**O(n log n) time** for the sort. The walk after it is O(n), or O(n log n) with a
[heap](wiki:heap-priority-queue). Comparing every pair would take O(n²).

## Common mistakes

- Assuming that the input is sorted. Only some problems promise it.
- Sorting a list of the caller in place with `.sort()`. `sorted` makes a new one.
- Testing overlap by looking for an end inside the other interval. That misses one that covers the
  other completely.
