from heapq import heappush, heappushpop


class Solution:
    def findKthLargest(self, nums: list[int], k: int) -> int:
        largest: list[int] = []
        for x in nums:
            if len(largest) < k:
                heappush(largest, x)
            else:
                heappushpop(largest, x)
        return largest[0]
