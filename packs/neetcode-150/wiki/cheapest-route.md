+++
title = "Cheapest route"
topics = ["Advanced Graphs"]
order = 1
problems = ["network-delay-time", "swim-in-rising-water"]
+++

Keep the nodes you can reach in a heap, with what they cost. Take the cheapest one out: its cost is
final. Then see what can be reached through it.

![The lowest cost from a to every other node](visuals/nearest-first.json)

## Why the lowest cost is final

![The straight way to b, beside a way round that starts with a higher cost](visuals/routes-lowest-is-final.json)

Any other way passes a node that still waits. That one costs at least as much already, and going on
can't make it cheaper, as long as **no cost is below 0**. Each edge puts at most one entry in the
heap: **O(E log V) time** and O(V + E) space.

> **More detail.**
>
> The algorithm is known as Dijkstra's. With equal costs it is the same as
> [Fewest steps](wiki:fewest-steps), where a queue is enough.

## Use it when

- You need the lowest cost, time or risk from one start, and steps have different costs.
- You need the time until **all** are reached: that is the largest of the lowest costs.
- A way is only as good as its **worst** step, such as the highest wall. Use `max`, not the sum.

> **More detail.**
>
> With a limit on the number of steps, or with costs below 0, see
> [Limited stops](wiki:limited-stops).
>
> With `max`, a way costs as much as its largest step. Going on can still never make it cheaper, so
> the lowest cost that waits is final here too.

## Template

A node gets its cost only when it comes out of the heap. So an old entry is one whose node has a cost
already.

```python
from heapq import heappop, heappush
from operator import add


def cheapest(start, neighbours, join=add) -> dict:
    """The lowest cost to each node. `neighbours(node)` gives pairs (other, cost)."""
    best = {}
    heap = [(0, start)]
    while heap:
        cost, node = heappop(heap)
        if node in best:
            continue  # an old entry: a cheaper one came out before
        best[node] = cost  # final
        for other, step in neighbours(node):
            if other not in best:
                heappush(heap, (join(cost, step), other))
    return best
```

With the roads of the animation, each written down for both of its ends:

```python example
roads = {
    "a": [("b", 2), ("c", 3)],
    "b": [("a", 2), ("c", 2), ("d", 7)],
    "c": [("a", 3), ("b", 2), ("d", 4), ("e", 6)],
    "d": [("b", 7), ("c", 4), ("e", 1)],
    "e": [("c", 6), ("d", 1)],
}

cheapest("a", roads.get)  # {"a": 0, "b": 2, "c": 3, "d": 7, "e": 8}
```

> **More detail.**
>
> This is a shorter form than in the animation, which writes a cost down when the node goes in and
> improves it later.
>
> For the worst step, call it with `join=max`.

## Common mistakes

![The cost of e when it goes into the heap, and when it comes out](visuals/routes-final-too-soon.json)

- No test for old entries. In the template, a higher cost would then replace the right one.
- `(node, cost)` in the heap. Tuples compare their first part first, so nodes come out by name.
- Costs below 0. A node that is finished could still become cheaper.
