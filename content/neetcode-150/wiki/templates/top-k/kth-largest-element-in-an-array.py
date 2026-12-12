class Solution:
    def findKthLargest(self, nums: list[int], k: int) -> int:
        top = TopK(k)
        for x in nums:
            top.add(x)
        return top.kth()
