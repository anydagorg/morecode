from heapq import heappop, heappush


class Solution:
    def networkDelayTime(self, times: list[list[int]], n: int, k: int) -> int:
        links: list[list[tuple[int, int]]] = [[] for _ in range(n + 1)]
        for u, v, w in times:
            links[u].append((v, w))
        arrival: dict[int, int] = {}
        heap = [(0, k)]
        while heap:
            time, node = heappop(heap)
            if node in arrival:
                continue
            arrival[node] = time
            for neighbour, w in links[node]:
                if neighbour not in arrival:
                    heappush(heap, (time + w, neighbour))
        return max(arrival.values()) if len(arrival) == n else -1
