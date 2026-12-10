from heapq import heapify, heappop, heappush


class Solution:
    def lastStoneWeight(self, stones: list[int]) -> int:
        heap = [-weight for weight in stones]
        heapify(heap)
        while len(heap) > 1:
            first = -heappop(heap)
            second = -heappop(heap)
            if first != second:
                heappush(heap, second - first)
        return -heap[0] if heap else 0
