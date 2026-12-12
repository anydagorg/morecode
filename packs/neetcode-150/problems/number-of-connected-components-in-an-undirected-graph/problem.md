An undirected graph has `n` nodes, numbered from 0 to `n - 1`, and each pair `[a, b]` in `edges`
joins the nodes `a` and `b`. A connected component is a group of nodes that can all reach one
another along edges, with no edge leading out of the group. A node with no edges is a component by
itself.

Return how many connected components the graph has.

## Examples

**Example 1**

```
Input: n = 6, edges = [[0, 3], [4, 1], [3, 5]]
Output: 3
```

The components are {0, 3, 5}, {1, 4} and {2}.

**Example 2**

```
Input: n = 4, edges = [[2, 0], [0, 3], [3, 1], [1, 2]]
Output: 1
```

The four edges form a loop through every node.

**Example 3**

```
Input: n = 3, edges = []
Output: 3
```

## Constraints

- `1 <= n <= 2000`
- `0 <= len(edges) <= 5000`
- `len(edges[i]) == 2`
- `0 <= a, b < n` and `a != b` for every pair `[a, b]`
- No edge is listed twice, in either direction.
