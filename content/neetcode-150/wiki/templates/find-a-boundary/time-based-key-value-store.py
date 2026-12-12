class TimeMap:
    def __init__(self):
        self.times: dict[str, list[int]] = {}
        self.values: dict[str, list[str]] = {}

    def set(self, key: str, value: str, timestamp: int) -> None:
        self.times.setdefault(key, []).append(timestamp)
        self.values.setdefault(key, []).append(value)

    def get(self, key: str, timestamp: int) -> str:
        i = last_up_to(self.times.get(key, []), timestamp)
        return self.values[key][i] if i >= 0 else ""
