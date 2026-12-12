class Solution:
    def findItinerary(self, tickets: list[list[str]]) -> list[str]:
        ways = {}
        for start, end in sorted(tickets, reverse=True):  # so that pop() gives the first by name
            ways.setdefault(start, []).append(end)
        return every_edge_once(ways, "JFK")
