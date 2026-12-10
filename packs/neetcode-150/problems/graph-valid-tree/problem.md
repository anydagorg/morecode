An undirected graph has `n` nodes, numbered from 0 to `n - 1`, and each pair `[a, b]` in `edges`
joins the nodes `a` and `b`.

Decide whether this graph is a tree: every node can be reached from every other one, and there is
no cycle, meaning no way to leave a node and come back to it without using an edge twice. Return
`True` for a tree and `False` otherwise.

## Examples

**Example 1**

```
Input: n = 6, edges = [[2, 0], [2, 1], [2, 3], [3, 4], [3, 5]]
Output: true
```

All six nodes are connected and nothing loops back.

**Example 2**

```
Input: n = 4, edges = [[0, 1], [1, 2], [2, 0]]
Output: false
```

Nodes 0, 1 and 2 form a cycle, and node 3 is cut off.

**Example 3**

```
Input: n = 4, edges = [[0, 1], [2, 3]]
Output: false
```

There is no cycle, but the graph is in two pieces.

## Constraints

- `1 <= n <= 2000`
- `0 <= len(edges) <= 5000`
- `len(edges[i]) == 2`
- `0 <= a, b < n` and `a != b` for every pair `[a, b]`
- No edge is listed twice, in either direction.
