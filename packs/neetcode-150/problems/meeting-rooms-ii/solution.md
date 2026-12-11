## Min-heap of end times

Handle the meetings by start time, keeping the end times of the meetings that occupy rooms in a
heap. If the earliest of them is over by the time the next meeting starts, that room is taken over;
if not, a new one is opened. The heap's final size is the number of rooms.

```python
import heapq


class Solution:
    def minMeetingRooms(self, intervals: list[list[int]]) -> int:
        busy_until: list[int] = []
        for start, end in sorted(intervals):
            if busy_until and busy_until[0] <= start:
                heapq.heapreplace(busy_until, end)
            else:
                heapq.heappush(busy_until, end)
        return len(busy_until)
```

- Time: O(n log n)
- Space: O(n)

## Two sorted lists

Which meeting ends does not matter, only when rooms come free. Sort the starts and the ends on
their own, and move through the starts with a pointer into the ends.

```python
class Solution:
    def minMeetingRooms(self, intervals: list[list[int]]) -> int:
        starts = sorted(start for start, _ in intervals)
        ends = sorted(end for _, end in intervals)
        rooms = 0
        ended = 0
        for start in starts:
            if ends[ended] <= start:
                ended += 1
            else:
                rooms += 1
        return rooms
```

- Time: O(n log n)
- Space: O(n)
