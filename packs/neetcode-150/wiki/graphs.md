+++
title = "Graphs"
topics = ["Graphs"]
overview = "Nodes joined any way"
problems = [
  "number-of-islands",
  "clone-graph",
  "max-area-of-island",
  "walls-and-gates",
  "rotting-oranges",
  "surrounded-regions",
  "pacific-atlantic-water-flow",
  "number-of-connected-components-in-an-undirected-graph",
  "graph-valid-tree",
  "redundant-connection",
  "course-schedule",
  "course-schedule-ii",
  "word-ladder",
]
+++

Things and the links between them. First say what a node is and what its neighbours are (cells of a
grid, courses, words one letter apart), then walk them, remembering what you have visited.

## Signals

- **Depth or breadth first:** connected areas, reachability, islands.
- **Breadth first:** the fewest steps when every step costs the same. Several starting points go
  into the queue together.
- **Topological order:** "this before that", prerequisites, detecting a cycle in a directed graph.
- **Union-find:** edges arrive one by one and you ask what is connected.

## Template

```python
from collections import deque


def distances(starts, neighbours) -> dict:
    seen = {start: 0 for start in starts}
    queue = deque(seen)
    while queue:
        node = queue.popleft()
        for other in neighbours(node):
            if other not in seen:
                seen[other] = seen[node] + 1
                queue.append(other)
    return seen


def topological_order(count: int, edges: list[tuple[int, int]]) -> list[int]:
    after: list[list[int]] = [[] for _ in range(count)]
    waiting = [0] * count
    for first, then in edges:
        after[first].append(then)
        waiting[then] += 1
    order = [node for node in range(count) if not waiting[node]]
    for node in order:  # the list grows as we walk it
        for other in after[node]:
            waiting[other] -= 1
            if not waiting[other]:
                order.append(other)
    return order  # shorter than count means there is a cycle


class UnionFind:
    def __init__(self, count: int) -> None:
        self.parent = list(range(count))
        self.size = [1] * count

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> bool:
        a, b = self.find(a), self.find(b)
        if a == b:
            return False  # already connected
        if self.size[a] < self.size[b]:
            a, b = b, a
        self.parent[b] = a
        self.size[a] += self.size[b]
        return True
```

## Cost

Walks and topological order are **O(V + E)** time and space; a grid is O(rows × cols). Union-find
operations are close to O(1) each.

## Common mistakes

- Marking a node visited when it leaves the queue rather than when it enters, so it enters twice.
- Adding only one direction of an undirected edge.
- Reading a "needs" pair backwards: `[a, b]` may mean that `b` comes before `a`.
- Forgetting nodes with no edges, or starting only from node 0 in a graph that is not connected.
- One `visited` set to find directed cycles: you need to tell "on the current path" from "done".

For weighted edges, see [advanced graphs](wiki:advanced-graphs).
