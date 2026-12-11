You are given one node of a connected, undirected graph. Make a deep copy of the whole graph and
return the copy of that node. The copy must have the same values and the same connections, built
entirely from new nodes: no node of the original may appear in it.

Each node has an integer `val` and a list `neighbors` of the nodes it is connected to. The values
are `1` to `n`, and the node you are given is the one with value `1`. The neighbours of a copied
node may be listed in any order.

A graph is written below as one list per node: entry `i`, counted from `1`, holds the values of node
`i`'s neighbours. `[]` is the empty graph, where you are given `None` and return `None`.

## Examples

**Example 1**

```
Input: node = [[2, 3], [1, 4], [1, 4], [2, 3]]
Output: [[2, 3], [1, 4], [1, 4], [2, 3]]
```

Four nodes in a ring: `1`, `2`, `4`, `3` and back to `1`.

**Example 2**

```
Input: node = [[]]
Output: [[]]
```

A single node with no neighbours.

**Example 3**

```
Input: node = []
Output: []
```

## Constraints

- The graph has between `0` and `100` nodes.
- `1 <= Node.val <= 100`, and node `i` has value `i`.
- There are no repeated edges and no edge from a node to itself.
- Every edge goes both ways, and every node can be reached from node `1`.
