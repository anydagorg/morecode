## Sort and merge

Sorted by start, any overlap is with the interval being built. Extend it while the next start does
not pass its end; otherwise begin a new one. Take the larger end, because a later interval may lie
inside an earlier one.

```python
class Solution:
    def merge(self, intervals: list[list[int]]) -> list[list[int]]:
        merged: list[list[int]] = []
        for start, end in sorted(intervals):
            if merged and start <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], end)
            else:
                merged.append([start, end])
        return merged
```

- Time: O(n log n)
- Space: O(n)
