+++
title = "Count overlaps"
topics = ["Intervals"]
order = 2
problems = [
  "meeting-rooms",
  "non-overlapping-intervals",
  "meeting-rooms-ii",
  "minimum-interval-to-include-each-query",
]
+++

Walk through the day. At every start one more meeting runs, and at every end one less. The largest
count on the way is the number of rooms.

![Counting how many of four meetings run at once](visuals/rooms-at-once.json)

## Why the pairs do not matter

![The same starts and ends in two different pairings, with the same count at every hour](visuals/intervals-pairs-do-not-matter.json)

A start adds one and an end takes one away, whichever meeting it belongs to. So forget the pairs and
sort all the hours: **O(n log n) time** and O(n) space.

> **More detail.**
>
> That many rooms are needed, since so many meetings run at one moment. They are also enough: when a
> meeting starts, the others that run are fewer than that, so a room is free.

## The example in code

```python example
def most_at_once(meetings: list[list[int]]) -> int:
    """The largest number of meetings that run at the same time."""
    changes = [(start, 1) for start, _ in meetings]
    changes += [(end, -1) for _, end in meetings]
    running = most = 0
    for _, change in sorted(changes):  # at the same hour, -1 comes first
        running += change
        most = max(most, running)
    return most


most_at_once([[1, 4], [2, 6], [4, 7], [5, 8]])  # 3
```

## Use it when

- The question is how many run at once, or how many rooms, seats or machines are needed.
- You must drop as few as possible so that none overlap. That is the same as keeping the most.
- For many points you need the best interval around each.

## Keep the most

![Three orders in which to keep meetings, and what each leaves](visuals/which-first.json)

Sort by **end**, and take each one that starts after the last one you took is over.

> **More detail.**
>
> It is [safe](wiki:is-the-greedy-choice-safe): take any best answer and swap its first meeting for
> the one that ends first. It ends no later, so the rest still fits.

## Template

`most_kept` keeps the most, and `shortest_around` finds the best interval for each point.

```python
import heapq


def most_kept(intervals: list[list[int]]) -> int:
    """How many intervals you can keep so that none overlap."""
    kept, free_from = 0, float("-inf")
    for start, end in sorted(intervals, key=lambda pair: pair[1]):
        if start >= free_from:
            kept, free_from = kept + 1, end
    return kept


def shortest_around(intervals: list[list[int]], points: list[int]) -> dict[int, int]:
    """For each point, the length of the shortest interval it is in, or -1."""
    waiting = sorted(intervals, reverse=True)  # the next to start is last
    running = []  # a heap of (length, end), the shortest on top
    found = {}
    for point in sorted(points):
        while waiting and waiting[-1][0] <= point:
            start, end = waiting.pop()
            heapq.heappush(running, (end - start + 1, end))
        while running and running[0][1] < point:
            heapq.heappop(running)  # over, and so for every later point
        found[point] = running[0][0] if running else -1
    return found
```

With the meetings of the last drawing:

```python example
most_kept([[1, 9], [2, 5], [4, 6], [5, 8]])  # 2: 2-5 and 5-8
```

> **More detail.**
>
> `most_kept` takes O(n log n) time for the sort.
>
> With `p` points, `shortest_around` sorts those too, and each interval joins the heap once and
> leaves it at most once: O((n + p) log (n + p)). Space is O(n + p).

## Common mistakes

![Two meetings that touch at 4, counted with the start first and with the end first](visuals/intervals-start-before-end.json)

- Keeping the shortest meeting first, or the one that starts first. Both can fail, as drawn above.
- Returning how many you kept when the question is how many to **remove**.
- Clearing the whole [heap](wiki:heap-priority-queue) of what is over. Only the top has to be right.
