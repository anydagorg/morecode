class Solution:
    def minMeetingRooms(self, intervals: list[list[int]]) -> int:
        starts = sorted(start for start, _ in intervals)
        ends = sorted(end for _, end in intervals)
        rooms = 0
        ended = 0
        for start in starts:
            if ends[ended] <= start:
                ended += 1  # reuse the room of a finished meeting
            else:
                rooms += 1
        return rooms
