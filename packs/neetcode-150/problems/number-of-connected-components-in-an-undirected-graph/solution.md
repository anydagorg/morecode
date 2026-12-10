## Search from every unvisited node

Build a list of neighbours for each node. Every time a node has not been visited yet, it belongs to
a new component: count it and mark everything reachable from it.

```python
class Solution:
    def countComponents(self, n: int, edges: list[list[int]]) -> int:
        neighbours: list[list[int]] = [[] for _ in range(n)]
        for a, b in edges:
            neighbours[a].append(b)
            neighbours[b].append(a)

        seen = [False] * n
        components = 0
        for start in range(n):
            if seen[start]:
                continue
            components += 1
            seen[start] = True
            stack = [start]
            while stack:
                for node in neighbours[stack.pop()]:
                    if not seen[node]:
                        seen[node] = True
                        stack.append(node)
        return components
```

- Time: O(V + E)
- Space: O(V + E)

## Union-find

Give every node its own group, represented by a root. For each edge, find the two roots; if they
differ, hang the smaller group under the larger and one component disappears. Shortening the chain
to the root on each lookup keeps the lookups almost constant.

```python
class Solution:
    def countComponents(self, n: int, edges: list[list[int]]) -> int:
        parent = list(range(n))
        size = [1] * n

        def find(x: int) -> int:
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        components = n
        for a, b in edges:
            a, b = find(a), find(b)
            if a == b:
                continue
            if size[a] < size[b]:
                a, b = b, a
            parent[b] = a
            size[a] += size[b]
            components -= 1
        return components
```

- Time: O(V + E · α(V)), where α is the inverse Ackermann function
- Space: O(V)
