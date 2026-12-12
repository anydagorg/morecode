import itertools


class Solution:
    def canAttendMeetings(self, intervals: list[list[int]]) -> bool:
        ordered = sorted(intervals)
        return all(
            first[1] <= second[0] for first, second in itertools.pairwise(ordered)
        )
