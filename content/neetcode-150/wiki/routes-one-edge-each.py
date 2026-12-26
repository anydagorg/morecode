"""A still drawing: what each node adds to the total, from the start and by its own edge."""

from math import inf

from visuals import column, graph, still

places = {"a": (0, 1), "b": (1, 0), "c": (1, 2), "d": (2, 1), "e": (3, 2)}
costs = {
    ("a", "b"): 2,
    ("a", "c"): 3,
    ("b", "c"): 2,
    ("b", "d"): 7,
    ("c", "d"): 4,
    ("c", "e"): 6,
    ("d", "e"): 1,
}
g = graph(places, list(costs))


def cost(a, b):
    return costs.get((a, b)) or costs.get((b, a)) or inf


def grow(from_start):
    """The template of the page, or the same with the costs added up from the start."""
    outside = dict.fromkeys(places, inf) | {"a": 0}
    came, added = {}, {}
    while outside:
        node = min(outside, key=outside.get)
        added[node] = outside.pop(node)
        for other in outside:
            new = cost(node, other) + (added[node] if from_start else 0)
            if new < outside[other]:
                outside[other], came[other] = new, node
    return added, [(came[node], node) for node in came]


def drawn(from_start, mark, title):
    added, edges = grow(from_start)
    parts = [added[node] for node in added if node != "a"]
    note = f"`{' + '.join(map(str, parts))} = {sum(parts)}`"
    marks = {mark: [*(node for node in places if node != "a"), *edges]}
    return sum(parts), column(g.draw(**marks, labels=costs | added), title=title, note=note)


(wrong, one), (right, other) = (
    drawn(True, "bad", "Its cost from a"),
    drawn(False, "done", "The one edge that joins it"),
)
assert (wrong, right) == (20, 9)

still("The number beside a node is what it adds to the total.", one, other)
