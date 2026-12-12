## Depth First Search

Map every original node to its copy. Asking for the copy of a node either finds it in the map, or
creates it, records it, and then asks for the copies of its neighbours. Recording it first is what
stops a cycle from recursing for ever.

```python
class Solution:
    def cloneGraph(self, node: "Node | None") -> "Node | None":
        copies = {}

        def clone(original):
            if original not in copies:
                copies[original] = Node(original.val)
                copies[original].neighbors = [clone(n) for n in original.neighbors]
            return copies[original]

        return clone(node) if node else None
```

- Time: O(V + E), for `V` nodes and `E` edges
- Space: O(V)

## Breadth First Search

The same map, filled level by level with a queue: a neighbour met for the first time gets its copy
and is queued, and every edge is added to the copy of the node being visited.

```python
class Solution:
    def cloneGraph(self, node: "Node | None") -> "Node | None":
        if not node:
            return None
        copies = {node: Node(node.val)}
        queue = deque([node])
        while queue:
            current = queue.popleft()
            for neighbor in current.neighbors:
                if neighbor not in copies:
                    copies[neighbor] = Node(neighbor.val)
                    queue.append(neighbor)
                copies[current].neighbors.append(copies[neighbor])
        return copies[node]
```

- Time: O(V + E)
- Space: O(V)
