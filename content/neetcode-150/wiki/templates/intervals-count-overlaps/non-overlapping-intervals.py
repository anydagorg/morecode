class Solution:
    def eraseOverlapIntervals(self, intervals: list[list[int]]) -> int:
        return len(intervals) - most_kept(intervals)
