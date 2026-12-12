from heapq import heappop, heappush


class Solution:
    def minInterval(self, intervals: list[list[int]], queries: list[int]) -> list[int]:
        ordered = sorted(intervals)
        answers = [-1] * len(queries)
        heap: list[tuple[int, int]] = []
        i = 0
        for q, j in sorted((q, j) for j, q in enumerate(queries)):
            while i < len(ordered) and ordered[i][0] <= q:
                left, right = ordered[i]
                heappush(heap, (right - left + 1, right))
                i += 1
            while heap and heap[0][1] < q:
                heappop(heap)
            if heap:
                answers[j] = heap[0][0]
        return answers
