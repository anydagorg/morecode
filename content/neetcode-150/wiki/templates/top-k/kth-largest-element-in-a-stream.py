class KthLargest:
    def __init__(self, k: int, nums: list[int]):
        self.top = TopK(k)
        for x in nums:
            self.top.add(x)

    def add(self, val: int) -> int:
        self.top.add(val)
        return self.top.kth()
