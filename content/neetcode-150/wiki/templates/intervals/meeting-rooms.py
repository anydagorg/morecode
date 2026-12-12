from itertools import pairwise


class Solution:
    def canAttendMeetings(self, intervals: list[list[int]]) -> bool:
        return not any(overlap(a, b) for a, b in pairwise(sorted(intervals)))
