+++
title = "Union-find"
topics = ["Graphs"]
order = 4
problems = [
  "number-of-connected-components-in-an-undirected-graph",
  "graph-valid-tree",
  "redundant-connection",
]
+++

Every group has a leader. Two nodes are connected when they have the same one. To join two groups,
let one leader follow the other.

![Adding six edges one by one, and finding the one that closes a loop](visuals/joining-groups.json)

## Why joining is fast

![A new arrow for every node of a group, beside one for its leader](visuals/graphs-one-link.json)

Only the leader changes, however large its group is. Asking means following the way to its end. The
template keeps the ways short, so each call takes **almost O(1) time**. Space is O(n).

> **More detail.**
>
> The others still point to their old leader, and from there the way goes on to the new one.
>
> The animation leaves out two things that keep the ways short: the smaller group follows the
> larger one, and whoever asks moves closer to the leader. With both, the ways stay a few steps long
> even for millions of nodes.

## Use it when

- Links come **one at a time**, and in between you ask what is connected.
- You look for the edge that closes a loop: its two ends have the same leader already.
- You count groups. Start with one for each node, and take one off for each edge that joins two.

> **More detail.**
>
> It can't take a link away, and it does not know the way between two nodes. When all the edges are
> there from the start, a [flood fill](wiki:grids-and-flood-fill) counts the groups just as well.

## Template

```python
class UnionFind:
    def __init__(self, count: int):
        self.leader = list(range(count))
        self.size = [1] * count
        self.groups = count

    def find(self, x: int) -> int:
        while self.leader[x] != x:
            self.leader[x] = self.leader[self.leader[x]]  # skip one
            x = self.leader[x]
        return x

    def join(self, a: int, b: int) -> bool:
        """False if the two were connected already."""
        a, b = self.find(a), self.find(b)
        if a == b:
            return False
        if self.size[a] < self.size[b]:
            a, b = b, a
        self.leader[b] = a
        self.size[a] += self.size[b]
        self.groups -= 1
        return True
```

The six edges of the animation, with 0 for `a`, 1 for `b` and so on:

```python example
edges = [(0, 1), (2, 3), (1, 2), (0, 3), (4, 5), (2, 5)]
groups = UnionFind(6)
[groups.join(a, b) for a, b in edges]
# [True, True, True, False, True, True]

groups.groups  # 1: everything is connected
```

A graph is a **tree** when it is one group without a loop: no `join` gives `False`, and one group is
left at the end.

## Common mistakes

![One node following another, beside one leader following another](visuals/graphs-left-behind.json)

- Comparing `self.leader[a]` with `self.leader[b]`. Those may be old leaders: ask `find`.
- Nodes numbered from 1. Make the list one longer, and don't count the extra group.
- Calling a graph a tree because it has n − 1 edges. It also has to be connected.

> **More detail.**
>
> What goes wrong in the picture is `self.leader[b] = a` with the two nodes themselves. The template
> looks up their leaders first.
>
> The list begins at 0, so with nodes from 1 its first place belongs to no node.
