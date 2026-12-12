class MedianFinder:
    def __init__(self):
        self.middle = Middle()

    def addNum(self, num: int) -> None:
        self.middle.add(num)

    def findMedian(self) -> float:
        return self.middle.median()
