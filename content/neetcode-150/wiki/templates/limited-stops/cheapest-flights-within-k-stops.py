class Solution:
    def findCheapestPrice(
        self, n: int, flights: list[list[int]], src: int, dst: int, k: int
    ) -> int:
        return cheapest_within(flights, src, k + 1).get(dst, -1)
