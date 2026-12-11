## Kruskal's algorithm

The cheapest way to connect everything is a minimum spanning tree. List all pairs with their
distances, sort them, and keep each edge that joins two groups not yet connected. Union-Find
answers that question quickly.

```python
class Solution:
    def minCostConnectPoints(self, points: list[list[int]]) -> int:
        n = len(points)
        parent = list(range(n))

        def find(i: int) -> int:
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        edges = sorted(
            (abs(x - a) + abs(y - b), i, j)
            for i, (x, y) in enumerate(points)
            for j, (a, b) in enumerate(points[:i])
        )
        total = 0
        for cost, i, j in edges:
            root_i, root_j = find(i), find(j)
            if root_i != root_j:
                parent[root_i] = root_j
                total += cost
        return total
```

- Time: O(n² log n)
- Space: O(n²)

## Prim's algorithm with a heap

Grow the tree from point 0. Each time a point joins, push its distance to every outside point; the
smallest entry whose point is still outside is the next edge of the tree.

```python
from heapq import heappop, heappush


class Solution:
    def minCostConnectPoints(self, points: list[list[int]]) -> int:
        in_tree = [False] * len(points)
        heap = [(0, 0)]
        total = 0
        added = 0
        while added < len(points):
            cost, i = heappop(heap)
            if in_tree[i]:
                continue
            in_tree[i] = True
            total += cost
            added += 1
            x, y = points[i]
            for j, (a, b) in enumerate(points):
                if not in_tree[j]:
                    heappush(heap, (abs(x - a) + abs(y - b), j))
        return total
```

- Time: O(n² log n)
- Space: O(n²)

## Prim's algorithm with an array

The graph is complete, so a heap is not needed. Keep, for each outside point, its cheapest distance
to the tree; after adding a point, update those distances and take the smallest.

```python
class Solution:
    def minCostConnectPoints(self, points: list[list[int]]) -> int:
        best = {i: float("inf") for i in range(1, len(points))}
        current = 0
        total = 0
        while best:
            x, y = points[current]
            for i in best:
                a, b = points[i]
                best[i] = min(best[i], abs(x - a) + abs(y - b))
            current = min(best, key=best.__getitem__)
            total += best.pop(current)
        return total
```

- Time: O(n²)
- Space: O(n)
