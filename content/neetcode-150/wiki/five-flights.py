"""A still drawing: the flights of the animation flights-by-round, and the two ways that matter."""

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
g = graph(places, list(costs), directed=True)


def drawn(route, title):
    ways = list(zip(route, route[1:]))
    total = sum(map(costs.get, ways))
    note = f"`{' + '.join(str(costs[way]) for way in ways)} = {total}`"
    return column(g.draw(done=[*route, *ways], labels=costs), title=title, note=note), total


(two, two_cost), (three, three_cost) = drawn("ace", "Two flights"), drawn("acde", "Three flights")
assert (two_cost, three_cost) == (9, 8)
still(
    "Two ways from `a` to `e`. With one stop at most, the dearer one is the answer.",
    two,
    three,
)
