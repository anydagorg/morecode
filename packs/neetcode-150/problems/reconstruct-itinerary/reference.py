class Solution:
    def findItinerary(self, tickets: list[list[str]]) -> list[str]:
        flights: dict[str, list[str]] = {}
        for origin, destination in sorted(tickets, reverse=True):
            flights.setdefault(origin, []).append(destination)
        stack = ["JFK"]
        route: list[str] = []
        while stack:
            if flights.get(stack[-1]):
                stack.append(flights[stack[-1]].pop())
            else:
                route.append(stack.pop())
        return route[::-1]
