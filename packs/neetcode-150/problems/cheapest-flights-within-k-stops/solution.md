## Dijkstra over (city, flights taken)

A dearer way into a city can still win if it used fewer flights. So treat the pair of city and
flight count as the node, and stop expanding a pair once its count reaches `k + 1`. A city can
also be skipped when it was already expanded with as few flights, since that trip was cheaper.

```python
from heapq import heappop, heappush


class Solution:
    def findCheapestPrice(
        self, n: int, flights: list[list[int]], src: int, dst: int, k: int
    ) -> int:
        routes: list[list[tuple[int, int]]] = [[] for _ in range(n)]
        for a, b, price in flights:
            routes[a].append((b, price))
        fewest = [k + 2] * n
        heap = [(0, 0, src)]
        while heap:
            fare, taken, city = heappop(heap)
            if city == dst:
                return fare
            if taken > k or taken >= fewest[city]:
                continue
            fewest[city] = taken
            for neighbour, price in routes[city]:
                heappush(heap, (fare + price, taken + 1, neighbour))
        return -1
```

- Time: O(m · k · log(m · k)), where m is the number of flights
- Space: O(n + m · k)

## Bellman-Ford with k + 1 rounds

After round `i`, `fares[c]` is the cheapest way to reach `c` with at most `i` flights. Each round
reads the previous fares and writes into a copy; updating in place would let one round chain several
flights and break the limit.

```python
class Solution:
    def findCheapestPrice(
        self, n: int, flights: list[list[int]], src: int, dst: int, k: int
    ) -> int:
        unreachable = float("inf")
        fares = [unreachable] * n
        fares[src] = 0
        for _ in range(k + 1):
            extended = fares.copy()
            for a, b, price in flights:
                if fares[a] + price < extended[b]:
                    extended[b] = fares[a] + price
            fares = extended
        return -1 if fares[dst] == unreachable else fares[dst]
```

- Time: O((n + m) · k)
- Space: O(n)
