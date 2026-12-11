## Search before each link

Add the links in order. Before adding `[a, b]`, search the links added so far for a path from `a`
to `b`. If there is one, this link completes the loop, and since all the loop's other links came
earlier, it is the answer.

```python
class Solution:
    def findRedundantConnection(self, edges: list[list[int]]) -> list[int]:
        links: list[list[int]] = [[] for _ in range(len(edges) + 1)]
        for a, b in edges:
            seen = {a}
            stack = [a]
            while stack:
                for other in links[stack.pop()]:
                    if other not in seen:
                        seen.add(other)
                        stack.append(other)
            if b in seen:
                return [a, b]
            links[a].append(b)
            links[b].append(a)
        return []
```

- Time: O(n²)
- Space: O(n)

## Union-find

Only whether two nodes are connected matters, not the path between them. A disjoint set union
answers that almost instantly: each group of connected nodes has a root, and adding a link merges
two groups. A link whose ends already have the same root closes the loop. Path compression and
union by size keep the trees shallow.

```python
class Solution:
    def findRedundantConnection(self, edges: list[list[int]]) -> list[int]:
        parent = list(range(len(edges) + 1))
        size = [1] * (len(edges) + 1)

        def find(node: int) -> int:
            while parent[node] != node:
                parent[node] = parent[parent[node]]
                node = parent[node]
            return node

        for a, b in edges:
            x, y = find(a), find(b)
            if x == y:
                return [a, b]
            if size[x] < size[y]:
                x, y = y, x
            parent[y] = x
            size[x] += size[y]
        return []
```

- Time: O(n · α(n)), which is close to O(n)
- Space: O(n)
