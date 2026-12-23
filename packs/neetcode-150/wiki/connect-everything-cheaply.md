+++
title = "Connect everything cheaply"
topics = ["Advanced Graphs"]
order = 2
problems = ["min-cost-to-connect-all-points"]
+++

Go through the edges from the cheapest to the dearest. Keep each one that joins two groups, and
leave out each one whose ends are connected already.

![Connecting five nodes at the lowest total cost](visuals/cheapest-edges.json)

## Why the cheapest edge can stay

![Two groups joined by a dear edge, then by the cheapest edge between them](visuals/routes-swap-an-edge.json)

The groups have to be joined somewhere. If a solution uses a dearer edge for it, swap that one for
the cheapest: everything is still connected, for less. Sorting takes nearly all the time:
**O(E log E)**.

> **More detail.**
>
> The result has n − 1 edges for n nodes and no loop. It is called a *minimum spanning tree*.

## The example in code

```python example
def connect(edges: list[tuple]) -> int:
    """The lowest total that connects all. An edge is (cost, a, b)."""
    group = {}  # for each node, the set of those it is connected to
    total = 0
    for cost, a, b in sorted(edges):  # the cheapest first
        one, other = group.get(a, {a}), group.get(b, {b})
        if b in one:
            continue  # connected already
        total += cost
        joined = one | other
        for node in joined:
            group[node] = joined
    return total


edges = [(2, "a", "b"), (3, "a", "c"), (2, "b", "c"), (7, "b", "d")]
edges += [(4, "c", "d"), (6, "c", "e"), (1, "d", "e")]
connect(edges)  # 9: 1 + 2 + 2 + 4
```

## Use it when

- Everything has to be **connected**: cables, pipes, roads.
- The **total** of the costs should be as low as possible.
- It does not matter how long the way between two nodes becomes.

> **More detail.**
>
> If the way from one node to another matters, see [Cheapest route](wiki:cheapest-route). In the
> animation, `a`-`c` is left out, though it is the cheapest way from `a` to `c`.

## Template

The example is *Kruskal's* algorithm, for a list of edges. This is *Prim's*: it grows a single group
from one node and always adds the nearest node outside it. It suits problems where any two nodes can
be joined.

```python
from math import inf


def connect_all(count: int, cost) -> int:
    """The lowest total that connects the nodes 0 to count - 1.

    `cost(a, b)` is the cost of joining two of them.
    """
    outside = dict.fromkeys(range(count), inf)  # what it costs to reach each node
    outside[0] = 0  # start anywhere
    total = 0
    while outside:
        node = min(outside, key=outside.get)  # the nearest one
        total += outside.pop(node)
        for other in outside:
            outside[other] = min(outside[other], cost(node, other))
    return total
```

> **More detail.**
>
> With a long list of edges, use [union-find](wiki:union-find) for the groups of Kruskal's.
>
> Prim's has no list of edges to make or to sort. The template takes **O(n²) time** and O(n) space.
> With n points there are about n² / 2 edges, so sorting them all would be slower, and would need
> them all in memory.

## Common mistakes

![What each node adds to the total: its cost from the start, or the one edge that joins it](visuals/routes-one-edge-each.json)

- Keeping an edge because it is cheap, without asking whether it closes a loop.
- Joining each node to its nearest neighbour. That can leave several groups apart.
- Going on when n − 1 edges are kept. Nothing can be added any more.
