## Sorted List

Keep the numbers sorted by inserting each one in its place. The median is then at the middle index.

```python
class MedianFinder:
    def __init__(self):
        self.numbers = []

    def addNum(self, num: int) -> None:
        insort(self.numbers, num)

    def findMedian(self) -> float:
        n = len(self.numbers)
        return (self.numbers[(n - 1) // 2] + self.numbers[n // 2]) / 2
```

- Time: O(n) to add, because the later elements move over; O(1) for the median
- Space: O(n)

## Two Heaps

The lower half goes in a max-heap and the upper half in a min-heap, so the two numbers around the
middle are on top. Each new number passes through the lower heap, which hands its largest to the
upper one; if the upper heap is then the bigger one, it hands its smallest back.

```python
class MedianFinder:
    def __init__(self):
        self.low = []  # the lower half, negated: a max-heap
        self.high = []  # the upper half: a min-heap

    def addNum(self, num: int) -> None:
        heappush(self.high, -heappushpop(self.low, -num))
        if len(self.high) > len(self.low):
            heappush(self.low, -heappop(self.high))

    def findMedian(self) -> float:
        if len(self.low) > len(self.high):
            return -self.low[0]
        return (self.high[0] - self.low[0]) / 2
```

- Time: O(log n) to add, O(1) for the median
- Space: O(n)
