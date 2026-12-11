class Entry:
    def __init__(self, key: int = 0, value: int = 0):
        self.key = key
        self.value = value
        self.prev: Entry | None = None
        self.next: Entry | None = None


class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.entries: dict[int, Entry] = {}
        # Dummy ends of the list, which runs from the least recently used to the most.
        self.oldest = Entry()
        self.newest = Entry()
        self.oldest.next = self.newest
        self.newest.prev = self.oldest

    def _unlink(self, entry: Entry) -> None:
        entry.prev.next = entry.next
        entry.next.prev = entry.prev

    def _use(self, entry: Entry) -> None:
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
