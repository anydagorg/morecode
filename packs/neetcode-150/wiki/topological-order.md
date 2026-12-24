+++
title = "Topological order"
topics = ["Graphs", "Advanced Graphs"]
order = 3
problems = ["course-schedule", "course-schedule-ii", "alien-dictionary"]
+++

Some things must come before others. Count for each how many it still waits for. Take one that waits
for nothing, cross it off for those behind it, and go on.

![Putting six tasks in an order that respects all arrows](visuals/what-comes-first.json)

## Why there is no wrong choice

![Either of two tasks that are ready taken first, and the order that follows](visuals/graphs-either-first.json)

Nothing that is left has to come before a task that is ready, so it can be taken at once. Each node
is taken once, and each edge is crossed off once: **O(V + E) time and space**.

> **More detail.**
>
> V is the number of nodes and E the number of edges. There is often more than one right order.

## Use it when

- The words are "before", "after", "needs", "depends on".
- You must say whether a plan is possible at all.
- The order itself is hidden and has to be worked out from examples.

> **More detail.**
>
> A plan is not possible when some things wait for each other in a circle.
>
> It needs edges with a direction. For loops in a graph without directions, see
> [Union-find](wiki:union-find).

## Template

```python
def in_order(nodes, edges) -> list:
    """The nodes, each behind all that must come before it. Empty if there is a circle."""
    after = {node: [] for node in nodes}
    waits = {node: 0 for node in nodes}
    for first, then in edges:
        after[first].append(then)
        waits[then] += 1
    order = [node for node in after if waits[node] == 0]
    for node in order:  # the list grows while we go through it
        for then in after[node]:
            waits[then] -= 1
            if waits[then] == 0:
                order.append(then)
    return order if len(order) == len(after) else []
```

The last line finds the circle. Those in one always wait for each other, so none of them is ever
added, and the order is too short.

The six tasks of the animation, and two tasks that wait for each other:

```python example
edges = [("a", "c"), ("b", "c"), ("b", "e")]
edges += [("c", "d"), ("d", "f"), ("e", "f")]
in_order("abcdef", edges)  # ["a", "b", "c", "e", "d", "f"]
in_order("ab", [("a", "b"), ("b", "a")])  # []: a circle
```

## When the order is hidden

A list of words sorted by an unknown alphabet tells you about pairs of letters. Compare each word
with the next one, and look at the **first** place where they differ.

There, the letter of the first word comes before that of the second. Each pair is an edge, and the
order of the letters is the alphabet.

> **More detail.**
>
> Only the first such place says something. What comes after it tells you nothing.
>
> If there is no such place, the shorter word has to come first. When it does not, the list is
> wrong.

## Common mistakes

![The pairs of Course Schedule read the wrong way round and the right way](visuals/graphs-pairs-turned.json)

- Forgetting nodes without edges. They belong in the order too.
- Looking for a circle with one set of seen nodes. Two ways to the same node are no circle.
- Going on after the order has come out too short. Test for the circle first.

> **More detail.**
>
> In the animation, `f` is reached by `d` and by `e`, and there is no circle.
