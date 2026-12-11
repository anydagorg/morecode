## Backtracking

Sort the tickets, then do a depth-first search from `"JFK"` that tries destinations in
alphabetical order, removing each ticket while it is in use and putting it back on failure. The
first route that uses every ticket is the answer.

```python
class Solution:
    def findItinerary(self, tickets: list[list[str]]) -> list[str]:
        flights: dict[str, list[str]] = {}
        for origin, destination in sorted(tickets):
            flights.setdefault(origin, []).append(destination)
        route = ["JFK"]

        def extend(airport: str) -> bool:
            if len(route) == len(tickets) + 1:
                return True
            options = flights.get(airport, [])
            for i in range(len(options)):
                destination = options.pop(i)
                route.append(destination)
                if extend(destination):
                    return True
                route.pop()
                options.insert(i, destination)
            return False

        extend("JFK")
        return route
```

- Time: exponential in the worst case
- Space: O(E), where E is the number of tickets

## Hierholzer's algorithm (recursive)

The route is an Eulerian path: it uses every edge once. Follow unused tickets, smallest first,
until an airport has none left, and only then record it. A dead end is recorded first, so it ends
up last, which is where it has to be. Detours that loop back are spliced in as the recursion
returns.

```python
class Solution:
    def findItinerary(self, tickets: list[list[str]]) -> list[str]:
        flights: dict[str, list[str]] = {}
        for origin, destination in sorted(tickets, reverse=True):
            flights.setdefault(origin, []).append(destination)
        route: list[str] = []

        def visit(airport: str) -> None:
            while flights.get(airport):
                visit(flights[airport].pop())
            route.append(airport)

        visit("JFK")
        return route[::-1]
```

- Time: O(E log E), for the sort
- Space: O(E)

## Hierholzer's algorithm (iterative)

The same walk with an explicit stack, which avoids Python's recursion limit on long routes.

```python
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
```

- Time: O(E log E)
- Space: O(E)
