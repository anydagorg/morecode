"""A still drawing: one graph, asked where you can get and what comes first."""

from collections import deque

from visuals import column, graph, still

places = {"a": (1, 0), "b": (0, 1), "c": (2, 1), "d": (1, 2), "e": (3, 0), "f": (3, 1)}
edges = [("a", "b"), ("a", "c"), ("b", "d"), ("c", "d"), ("e", "f")]


def steps_from(start):
    steps, queue = {start: 0}, deque([start])
    while queue:
        node = queue.popleft()
        for a, b in edges:
            for here, there in ((a, b), (b, a)):
                if here == node and there not in steps:
                    steps[there] = steps[node] + 1
                    queue.append(there)
    return steps


def in_order():
    order = []
    while len(order) < len(places):
        order.append(
            next(
                node
                for node in places
                if node not in order and all(a in order for a, b in edges if b == node)
            )
        )
    return {node: turn for turn, node in enumerate(order, 1)}


plain, arrows = graph(places, edges), graph(places, edges, directed=True)
steps, turns = steps_from("a"), in_order()
reached = [*steps, *((a, b) for a, b in edges if a in steps)]
assert all(turns[a] < turns[b] for a, b in edges)
assert [node for node in places if node not in steps] == ["e", "f"]

still(
    "No way leads from `a` to `e` or `f`, so they have no number at first. An arrow means before.",
    column(
        plain.draw(open=reached, now="a", labels=steps),
        title="Where can you get from a?",
        note="The number is the fewest steps.",
    ),
    column(
        arrows.draw(labels={n: f"{turn}." for n, turn in turns.items()}),
        title="What comes first?",
        note="The number is the place in the order.",
    ),
)
