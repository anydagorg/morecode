import heapq


class MedianFinder:
    def __init__(self):
        self.low: list[int] = []  # the lower half, negated: a max-heap
        self.high: list[int] = []  # the upper half: a min-heap

    def addNum(self, num: int) -> None:
        heapq.heappush(self.high, -heapq.heappushpop(self.low, -num))
        if len(self.high) > len(self.low):
            heapq.heappush(self.low, -heapq.heappop(self.high))

    def findMedian(self) -> float:
        if len(self.low) > len(self.high):
            return float(-self.low[0])
        return (self.high[0] - self.low[0]) / 2
