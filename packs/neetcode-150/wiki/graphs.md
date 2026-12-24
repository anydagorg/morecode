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

A graph is a set of things, the **nodes**, and the links between them, the **edges**. There may be
several ways to a node, loops, or no way at all.

## What does your problem ask?

![One graph, asked where you can get from a node and what comes first](visuals/graphs-which-question.json)

- What can be reached, or the size and number of areas: [Grids and flood fill](wiki:grids-and-flood-fill)
- The fewest steps, when every step costs the same: [Fewest steps](wiki:fewest-steps)
- An order in which some things must come before others: [Topological order](wiki:topological-order)
- Whether two things are connected, while links are added one by one: [Union-find](wiki:union-find)

> **More detail.**
>
> A tree is a graph with exactly one way to each node, and no loops.
>
> When the links have different costs, see [Advanced graphs](wiki:advanced-graphs).

## Find the graph first

Often the problem does not say "graph". Ask what a node is, and what its neighbours are. A node can
be a square of a grid, a course, or a word, with the words one letter away as its neighbours.

A list of edges is slow to search. Turn it into lists of neighbours once:

```python
from collections import defaultdict


def neighbours_of(edges: list) -> dict:
    near = defaultdict(list)
    for a, b in edges:
        near[a].append(b)
        near[b].append(a)  # leave this out when the edges have a direction
    return near
```

## Remember where you have been

Loops would keep a walk busy for ever, so every walk has a set of nodes it has seen. Add a node when
you **find** it. If you wait until you come to it, it can be in line twice.

Here is everything that is connected to `a` in the drawing:

```python example
def connected_to(start, near: dict) -> set:
    seen = set()

    def visit(node):
        seen.add(node)
        for other in near[node]:
            if other not in seen:
                visit(other)

    visit(start)
    return seen


edges = [("a", "b"), ("a", "c"), ("b", "d"), ("c", "d"), ("e", "f")]
connected_to("a", neighbours_of(edges))  # {"a", "b", "c", "d"}
```

A walk takes **O(V + E) time**, with V nodes and E edges.

> **More detail.**
>
> A walk enters each node once and looks along each edge at most twice. A grid has about two edges
> for each square, so that is O(rows × columns).
