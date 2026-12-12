class Solution:
    def networkDelayTime(self, times: list[list[int]], n: int, k: int) -> int:
        near = {node: [] for node in range(1, n + 1)}
        for a, b, time in times:
            near[a].append((b, time))
        best = cheapest(k, near.get)
        return max(best.values()) if len(best) == n else -1
