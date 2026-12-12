+++
title = "Advanced graphs"
topics = ["Advanced Graphs"]
overview = "The cheapest route through"
problems = [
  "network-delay-time",
  "min-cost-to-connect-all-points",
  "cheapest-flights-within-k-stops",
  "alien-dictionary",
  "reconstruct-itinerary",
  "swim-in-rising-water",
]
+++

[Graph](wiki:graphs) problems with weights or hidden structure: shortest paths, cheapest ways to
connect everything, and orderings you have to work out before you can sort them.

## Signals

- **Dijkstra:** the cheapest or fastest route, with non-negative costs.
- **Bellman-Ford:** a limit on the number of edges, or negative costs.
- **Minimum spanning tree:** connect all points at the lowest total cost.
- **Topological sort** on edges you must deduce, such as an unknown alphabet from a sorted word
  list.
- **Eulerian path:** use every edge exactly once.

## Template

```python
import heapq


def dijkstra(graph: dict, start) -> dict:
    """graph[node] is a list of (neighbour, cost) pairs."""
    best = {start: 0}
    heap = [(0, start)]
    while heap:
        cost, node = heapq.heappop(heap)
        if cost > best[node]:
            continue  # an old entry
        for other, step in graph.get(node, []):
            if other not in best or cost + step < best[other]:
                best[other] = cost + step
                heapq.heappush(heap, (best[other], other))
    return best


def bellman_ford(count: int, edges, start: int, rounds: int) -> list[float]:
    best = [float("inf")] * count
    best[start] = 0
    for _ in range(rounds):  # at most this many edges on a path
        previous = best.copy()
        for a, b, cost in edges:
            best[b] = min(best[b], previous[a] + cost)
    return best


def use_every_edge(graph: dict, start) -> list:
    """Hierholzer: graph[node] lists its neighbours, and is emptied."""
    stack, path = [start], []
    while stack:
        while graph.get(stack[-1]):
            stack.append(graph[stack[-1]].pop())
        path.append(stack.pop())  # stuck: this node comes last of what is left
    return path[::-1]
```

When a path costs as much as its **largest** step rather than their sum, Dijkstra still works with
`max(cost, step)` in place of `cost + step`.

For a minimum spanning tree, sort the edges by cost and keep each one that joins two separate parts
([union-find](wiki:graphs#template)), or grow from one node with a heap (Prim).

## Cost

Dijkstra **O((V + E) log V)**; Bellman-Ford O(rounds × E); sorting edges for a spanning tree
O(E log E); topological sort and Hierholzer O(V + E), plus any sorting of neighbours.

## Common mistakes

- Dijkstra with negative costs.
- Settling a node when it is pushed instead of when it is popped.
- Bellman-Ford reading this round's updates when paths are limited: copy first.
- Deducing an order: only the **first** differing letter of two neighbouring words says anything,
  and a longer word before its own prefix means no order exists.
