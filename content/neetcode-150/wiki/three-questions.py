"""A still drawing: one graph, and the three questions that are asked of it."""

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
group = list(steps)
others = [node for node in places if node not in group]


def within(nodes):
    return [*nodes, *((a, b) for a, b in edges if a in nodes)]


assert all(turns[a] < turns[b] for a, b in edges) and others == ["e", "f"]
still(
    "One graph, three questions. What is connected: two groups, one marked and one with ticks. How many steps from a: "
    "the number beside each node it can reach. What comes first, if an arrow means before: the place of "
    "each node in the order.",
    column(plain.draw(open=within(group), done=within(others)), title="Connected?"),
    column(plain.draw(now="a", open=group[1:], labels=steps), title="How far from a?"),
    column(arrows.draw(labels={n: f"{turn}." for n, turn in turns.items()}), title="In what order?"),
)
