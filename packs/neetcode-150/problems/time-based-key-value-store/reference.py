class TimeMap:
    def __init__(self):
        self.history: dict[str, list[tuple[int, str]]] = {}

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
