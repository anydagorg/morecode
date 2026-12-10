## Count the edges, then search

A tree on `n` nodes has exactly `n - 1` edges. If the count is right and every node can be reached
from node 0, no edge is left over to form a cycle, so the graph is a tree.

```python
class Solution:
    def validTree(self, n: int, edges: list[list[int]]) -> bool:
        if len(edges) != n - 1:
            return False
        neighbours: list[list[int]] = [[] for _ in range(n)]
        for a, b in edges:
            neighbours[a].append(b)
            neighbours[b].append(a)

        seen = {0}
        stack = [0]
        while stack:
            for node in neighbours[stack.pop()]:
                if node not in seen:
                    seen.add(node)
                    stack.append(node)
        return len(seen) == n
```

- Time: O(V + E)
- Space: O(V + E)

## Count the edges, then union-find

The other property works too. Add the edges one by one to a union-find: an edge whose two ends are
already in one group closes a cycle. With `n - 1` edges and no cycle, all nodes end up in one
group.

```python
class Solution:
    def validTree(self, n: int, edges: list[list[int]]) -> bool:
        if len(edges) != n - 1:
            return False
        parent = list(range(n))

        def find(x: int) -> int:
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for a, b in edges:
            a, b = find(a), find(b)
            if a == b:
                return False
            parent[a] = b
        return True
```

- Time: O(V · α(V)), since it only runs when there are `V - 1` edges
- Space: O(V)
