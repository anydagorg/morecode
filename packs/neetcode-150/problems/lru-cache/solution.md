## A List in Order of Use

Keep `[key, value]` pairs in a list, the least recently used first. Using a key moves its pair to
the end, and a full cache drops the first pair. Finding a key means walking the list, so this does
not meet the goal.

```python
class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.pairs = []

    def get(self, key: int) -> int:
        for i, (found, value) in enumerate(self.pairs):
            if found == key:
                self.pairs.append(self.pairs.pop(i))
                return value
        return -1

    def put(self, key: int, value: int) -> None:
        if self.get(key) != -1:
            self.pairs.pop()
        elif len(self.pairs) == self.capacity:
            self.pairs.pop(0)
        self.pairs.append((key, value))
```

- Time: O(n) per call
- Space: O(n)

## Dictionary and Doubly Linked List

A dictionary goes from each key to its node in a doubly linked list ordered by last use. A node can
be unlinked and put back at the newest end without walking the list. The dummy nodes `oldest` and
`newest` stand at the two ends, so every real node has a neighbour on both sides.

```python
class Entry:
    def __init__(self, key: int = 0, value: int = 0):
        self.key = key
        self.value = value
        self.prev = None
        self.next = None


class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.entries = {}
        self.oldest = Entry()
        self.newest = Entry()
        self.oldest.next = self.newest
        self.newest.prev = self.oldest

    def _unlink(self, entry):
        entry.prev.next = entry.next
        entry.next.prev = entry.prev

    def _use(self, entry):
        entry.prev = self.newest.prev
        entry.next = self.newest
        entry.prev.next = entry
        self.newest.prev = entry

    def get(self, key: int) -> int:
        entry = self.entries.get(key)
        if entry is None:
            return -1
        self._unlink(entry)
        self._use(entry)
        return entry.value

    def put(self, key: int, value: int) -> None:
        entry = self.entries.get(key)
        if entry is None:
            entry = self.entries[key] = Entry(key, value)
        else:
            entry.value = value
            self._unlink(entry)
        self._use(entry)
        if len(self.entries) > self.capacity:
            stale = self.oldest.next
            self._unlink(stale)
            del self.entries[stale.key]
```

- Time: O(1) per call, on average
- Space: O(capacity)

## `OrderedDict`

Python's `OrderedDict` is this structure already: it keeps its keys in order, moves one to the end
with `move_to_end` and removes the first with `popitem(last=False)`.

```python
from collections import OrderedDict


class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.entries = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.entries:
            return -1
        self.entries.move_to_end(key)
        return self.entries[key]

    def put(self, key: int, value: int) -> None:
        self.entries[key] = value
        self.entries.move_to_end(key)
        if len(self.entries) > self.capacity:
            self.entries.popitem(last=False)
```

- Time: O(1) per call, on average
- Space: O(capacity)
