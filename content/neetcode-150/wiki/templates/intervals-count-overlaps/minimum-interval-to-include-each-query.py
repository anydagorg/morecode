class Solution:
    def minInterval(self, intervals: list[list[int]], queries: list[int]) -> list[int]:
        found = shortest_around(intervals, queries)
        return [found[point] for point in queries]
