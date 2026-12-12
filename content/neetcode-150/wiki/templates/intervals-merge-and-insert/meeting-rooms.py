class Solution:
    def canAttendMeetings(self, intervals: list[list[int]]) -> bool:
        return not any_clash(intervals)
