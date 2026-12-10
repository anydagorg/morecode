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
