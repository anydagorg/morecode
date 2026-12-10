## Add, sort and merge

Append the new interval, sort everything by start, and merge neighbours that overlap. It works for
any input, but ignores that the list was already sorted.

```python
class Solution:
    def insert(
        self, intervals: list[list[int]], newInterval: list[int]
    ) -> list[list[int]]:
        merged: list[list[int]] = []
        for start, end in sorted(intervals + [newInterval]):
            if merged and start <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], end)
            else:
                merged.append([start, end])
        return merged
```

- Time: O(n log n)
- Space: O(n)

## One pass

Each existing interval is in one of three places. If it ends before the new one starts, it stays in
front. If it starts after the new one ends, it stays behind. Otherwise they overlap, and the new
interval grows to cover it. Growing never reaches an interval already placed in front, because the
existing intervals are apart from each other.

```python
class Solution:
    def insert(
        self, intervals: list[list[int]], newInterval: list[int]
    ) -> list[list[int]]:
        start, end = newInterval
        before: list[list[int]] = []
        after: list[list[int]] = []
        for interval in intervals:
            if interval[1] < start:
                before.append(interval)
            elif interval[0] > end:
                after.append(interval)
            else:
                start = min(start, interval[0])
                end = max(end, interval[1])
        return before + [[start, end]] + after
```

- Time: O(n)
- Space: O(n) for the answer

Binary search can find the overlapping stretch in O(log n), but building the new list still takes
O(n).
