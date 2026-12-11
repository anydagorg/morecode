## Scan the History

Keep, for each key, the list of what was set. A lookup walks it from the newest entry back and
stops at the first one that is old enough.

```python
class TimeMap:
    def __init__(self):
        self.history = {}

    def set(self, key: str, value: str, timestamp: int) -> None:
        self.history.setdefault(key, []).append((timestamp, value))

    def get(self, key: str, timestamp: int) -> str:
        for time, value in reversed(self.history.get(key, [])):
            if time <= timestamp:
                return value
        return ""
```

- Time: O(1) for `set`, O(n) for `get`, where `n` is the number of values of the key
- Space: O(s), where `s` is the number of calls to `set`

## Binary Search

The times given to `set` only grow, so every list is already sorted by time. The answer to `get` is
the last entry that is not after `timestamp`: search for it, keeping the best value seen while the
range shrinks.

```python
class TimeMap:
    def __init__(self):
        self.history = {}

    def set(self, key: str, value: str, timestamp: int) -> None:
        self.history.setdefault(key, []).append((timestamp, value))

    def get(self, key: str, timestamp: int) -> str:
        entries = self.history.get(key, [])
        found = ""
        low, high = 0, len(entries) - 1
        while low <= high:
            middle = (low + high) // 2
            time, value = entries[middle]
            if time <= timestamp:
                found = value
                low = middle + 1
            else:
                high = middle - 1
        return found
```

- Time: O(1) for `set`, O(log n) for `get`
- Space: O(s)

## The Library's Binary Search

With the times in a list of their own, `bisect_right` gives the position after the last time that is
not too late.

```python
from bisect import bisect_right


class TimeMap:
    def __init__(self):
        self.times = {}
        self.values = {}

    def set(self, key: str, value: str, timestamp: int) -> None:
        self.times.setdefault(key, []).append(timestamp)
        self.values.setdefault(key, []).append(value)

    def get(self, key: str, timestamp: int) -> str:
        after = bisect_right(self.times.get(key, []), timestamp)
        return self.values[key][after - 1] if after else ""
```

- Time: O(1) for `set`, O(log n) for `get`
- Space: O(s)
