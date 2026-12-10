## Dynamic programming

Sort by start. For each interval, find the longest chain of non-overlapping intervals that ends
with it, by looking at every earlier interval that finishes before it begins. What is not in the
longest chain must be deleted.

```python
class Solution:
    def eraseOverlapIntervals(self, intervals: list[list[int]]) -> int:
        ordered = sorted(intervals)
        chain = [1] * len(ordered)
        for i, (start, _) in enumerate(ordered):
            for j in range(i):
                if ordered[j][1] <= start:
                    chain[i] = max(chain[i], chain[j] + 1)
        return len(ordered) - max(chain)
```

- Time: O(n²)
- Space: O(n)

## Greedy by end point

Among all intervals, keeping the one that ends first can never hurt: it leaves the most room for
the others. So walk the intervals in the order of their ends and keep each one that starts at or
after the end of the last one kept.

```python
class Solution:
    def eraseOverlapIntervals(self, intervals: list[list[int]]) -> int:
        kept = 0
        free_from = float("-inf")
        for start, end in sorted(intervals, key=lambda interval: interval[1]):
            if start >= free_from:
                kept += 1
                free_from = end
        return len(intervals) - kept
```

- Time: O(n log n)
- Space: O(n) for the sorted copy
