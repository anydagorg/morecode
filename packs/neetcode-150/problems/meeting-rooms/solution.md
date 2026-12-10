## Compare every pair

Two meetings clash when the later of their start times is before the earlier of their end times.
Check that for each pair.

```python
class Solution:
    def canAttendMeetings(self, intervals: list[list[int]]) -> bool:
        for i, (start, end) in enumerate(intervals):
            for other_start, other_end in intervals[i + 1 :]:
                if max(start, other_start) < min(end, other_end):
                    return False
        return True
```

- Time: O(n²)
- Space: O(n) for the slices

## Sort by start

In order of start time, a meeting that clashes with any later one also clashes with the very next
one, since that one starts no later. So only neighbours need comparing.

```python
class Solution:
    def canAttendMeetings(self, intervals: list[list[int]]) -> bool:
        ordered = sorted(intervals)
        return all(first[1] <= second[0] for first, second in zip(ordered, ordered[1:]))
```

- Time: O(n log n)
- Space: O(n)
