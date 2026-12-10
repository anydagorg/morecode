## Bellman-Ford

A shortest path uses at most `n - 1` links. Relaxing every link `n - 1` times therefore gives every
shortest distance from `k`; the answer is the largest of them.

```python
class Solution:
    def networkDelayTime(self, times: list[list[int]], n: int, k: int) -> int:
        arrival = [float("inf")] * (n + 1)
        arrival[k] = 0
        for _ in range(n - 1):
            for u, v, w in times:
                arrival[v] = min(arrival[v], arrival[u] + w)
        last = max(arrival[1:])
        return -1 if last == float("inf") else last
```

- Time: O(V · E)
- Space: O(V)

## Dijkstra's algorithm

With no negative weights, the unreached machine with the smallest tentative time already has its
final time. Take it from a min-heap, then offer new times to its neighbours. The last machine to be
settled gives the answer.

```python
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
```

- Time: O(E log V)
- Space: O(V + E)
